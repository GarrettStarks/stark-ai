import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { CLOSET_BUCKET } from "@/lib/closet";

const STALE_MS = 2 * 60 * 1000;
const PAGE_LIMIT = 3;

type Draft = {
  name: string | null;
  brand: string | null;
  category: string | null;
  color: string | null;
  material: string | null;
  image: string | null;
  price: number | null;
  currency: string | null;
  retailer: string | null;
};

export async function lookupClosetProduct(id: string, accessToken: string): Promise<void> {
  const supabase = authed(accessToken);
  const row = await claim(supabase, id);
  if (!row) return;
  try {
    const key = process.env.GOOGLE_CLOUD_API_KEY;
    if (!key) {
      await finish(supabase, id, { lookup_status: "failed" });
      return;
    }
    const path = objectPath(row.source_photo_url || row.photo_url || "");
    const downloaded = await supabase.storage.from(CLOSET_BUCKET).download(path);
    if (downloaded.error || !downloaded.data) {
      await finish(supabase, id, { lookup_status: "failed" });
      return;
    }
    const pages = await searchPages(key, Buffer.from(await downloaded.data.arrayBuffer()).toString("base64"));
    const draft = await firstProduct(pages);
    if (!draft?.name) {
      await finish(supabase, id, { lookup_status: "not_found" });
      return;
    }
    const photo = draft.image ? await storeProductImage(supabase, id, draft.image) : null;
    await finish(supabase, id, {
      lookup_status: "found",
      status: "owned",
      name: draft.name,
      ...(draft.brand ? { brand: draft.brand } : {}),
      ...(draft.category ? { category: draft.category } : {}),
      ...(draft.color ? { color: draft.color } : {}),
      ...(draft.material ? { material: draft.material } : {}),
      ...(draft.retailer ? { retailer: draft.retailer } : {}),
      ...(draft.pageUrl ? { product_url: draft.pageUrl } : {}),
      ...(draft.price != null ? { retail_value: draft.price } : {}),
      ...(draft.currency ? { currency: draft.currency } : {}),
      ...(photo ? { photo_url: photo } : {}),
    });
  } catch {
    await finish(supabase, id, { lookup_status: "failed" });
  }
}

function authed(accessToken: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Your account is not connected.");
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function claim(
  supabase: SupabaseClient,
  id: string,
): Promise<{ source_photo_url: string | null; photo_url: string | null } | null> {
  const { data: row, error } = await supabase
    .from("closet_items")
    .select("lookup_status, lookup_started_at, source_photo_url, photo_url")
    .eq("id", id)
    .maybeSingle();
  if (error || !row || row.lookup_status !== "processing") return null;
  const started = row.lookup_started_at ? Date.parse(row.lookup_started_at) : 0;
  if (started && Date.now() - started < STALE_MS) return null;
  let update = supabase
    .from("closet_items")
    .update({ lookup_started_at: new Date().toISOString() })
    .eq("id", id)
    .eq("lookup_status", "processing");
  update = row.lookup_started_at ? update.eq("lookup_started_at", row.lookup_started_at) : update.is("lookup_started_at", null);
  const claimed = await update.select("id");
  if (claimed.error || !claimed.data?.length) return null;
  return { source_photo_url: row.source_photo_url, photo_url: row.photo_url };
}

async function finish(supabase: SupabaseClient, id: string, patch: Record<string, unknown>) {
  await supabase.from("closet_items").update(patch).eq("id", id).eq("lookup_status", "processing");
}

function objectPath(value: string) {
  return value.replace(/^closet-photos\//, "");
}

async function searchPages(key: string, image: string): Promise<string[]> {
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requests: [{ image: { content: image }, features: [{ type: "WEB_DETECTION", maxResults: 8 }] }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Vision search failed.");
  const payload = (await response.json()) as {
    responses?: { error?: { message?: string }; webDetection?: { pagesWithMatchingImages?: { url?: string }[] } }[];
  };
  const result = payload.responses?.[0];
  if (result?.error) throw new Error(result.error.message || "Vision search failed.");
  const pages: string[] = [];
  for (const page of result?.webDetection?.pagesWithMatchingImages ?? []) {
    if (!page.url || pages.includes(page.url)) continue;
    if (!publicHttps(page.url)) continue;
    pages.push(page.url);
    if (pages.length === PAGE_LIMIT) break;
  }
  return pages;
}

async function firstProduct(pages: string[]): Promise<(Draft & { pageUrl: string }) | null> {
  for (const page of pages) {
    const url = publicHttps(page);
    if (!url) continue;
    try {
      const html = await readHtml(url);
      if (!html) continue;
      const draft = productFromHtml(html.html, html.finalUrl);
      if (draft?.name) return { ...draft, pageUrl: html.finalUrl.toString() };
    } catch {
      continue;
    }
  }
  return null;
}

async function readHtml(url: URL): Promise<{ html: string; finalUrl: URL } | null> {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
    headers: { accept: "text/html", "user-agent": browserAgent() },
  });
  if (!response.ok) return null;
  const finalUrl = publicHttps(response.url);
  if (!finalUrl) return null;
  const type = response.headers.get("content-type") ?? "";
  if (type && !type.includes("html") && !type.includes("xml")) return null;
  const html = (await response.text()).slice(0, 1_000_000);
  return { html, finalUrl };
}

function productFromHtml(html: string, pageUrl: URL): Draft | null {
  const drafts: Draft[] = [];
  for (const raw of jsonLd(html)) walk(raw, pageUrl, drafts);
  const title = meta(html, "og:title");
  const site = meta(html, "og:site_name");
  const ranked = drafts
    .filter((draft) => draft.name)
    .sort((a, b) => score(b, title) - score(a, title));
  const chosen = ranked[0];
  if (chosen?.name) {
    if (!chosen.retailer && site) chosen.retailer = clip(site, 80);
    return chosen;
  }
  if ((meta(html, "og:type") ?? "").toLowerCase() !== "product" || !title) return null;
  const image = meta(html, "og:image");
  const price = numberOrNull(meta(html, "product:price:amount"));
  return {
    name: clip(title, 200),
    brand: clip(meta(html, "product:brand"), 80),
    category: null,
    color: null,
    material: null,
    image: image ? absolute(image, pageUrl) : null,
    price,
    currency: clip(meta(html, "product:price:currency"), 8),
    retailer: clip(site, 80),
  };
}

function score(draft: Draft, title: string | null) {
  const named = title && draft.name && draft.name.toLowerCase() === title.toLowerCase() ? 8 : 0;
  return named + (draft.image ? 2 : 0) + (draft.price != null ? 1 : 0);
}

function jsonLd(html: string): unknown[] {
  const found: unknown[] = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = decode(match[1]).trim();
    try {
      found.push(JSON.parse(raw));
    } catch {
      continue;
    }
  }
  return found;
}

function walk(node: unknown, pageUrl: URL, drafts: Draft[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const entry of node) walk(entry, pageUrl, drafts);
    return;
  }
  const record = node as Record<string, unknown>;
  if (isProduct(record["@type"])) drafts.push(draftFromProduct(record, pageUrl));
  if (record["@graph"]) walk(record["@graph"], pageUrl, drafts);
  if (record.mainEntity) walk(record.mainEntity, pageUrl, drafts);
}

function isProduct(type: unknown) {
  const types = Array.isArray(type) ? type : type ? [type] : [];
  return types.some((value) => String(value) === "Product" || String(value).endsWith("/Product"));
}

function draftFromProduct(record: Record<string, unknown>, pageUrl: URL): Draft {
  const offer = priceOf(record.offers);
  return {
    name: clip(asText(record.name), 200),
    brand: clip(brandOf(record.brand), 80),
    category: clip(asText(record.category), 80),
    color: clip(asText(record.color), 80),
    material: clip(asText(record.material), 80),
    image: imageOf(record.image, pageUrl),
    price: offer?.price ?? null,
    currency: offer?.currency ?? null,
    retailer: null,
  };
}

function brandOf(value: unknown): string | null {
  if (typeof value === "string") return asText(value);
  if (value && typeof value === "object" && "name" in value) return asText((value as { name: unknown }).name);
  return null;
}

function priceOf(offers: unknown): { price: number; currency: string | null } | null {
  const offer = Array.isArray(offers) ? offers[0] : offers;
  if (!offer || typeof offer !== "object") return null;
  const record = offer as Record<string, unknown>;
  const price = numberOrNull(record.price ?? record.lowPrice);
  if (price == null) return null;
  return { price, currency: clip(asText(record.priceCurrency), 8) };
}

function imageOf(value: unknown, pageUrl: URL): string | null {
  if (typeof value === "string") return absolute(value, pageUrl);
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = imageOf(entry, pageUrl);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === "object" && "url" in value) return imageOf((value as { url: unknown }).url, pageUrl);
  return null;
}

function absolute(value: string, pageUrl: URL): string | null {
  try {
    const url = new URL(value, pageUrl);
    return publicHttps(url.toString()) ? url.toString() : null;
  } catch {
    return null;
  }
}

async function storeProductImage(supabase: SupabaseClient, id: string, imageUrl: string): Promise<string | null> {
  const url = publicHttps(imageUrl);
  if (!url) return null;
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
    headers: { accept: "image/*", "user-agent": browserAgent() },
  });
  if (!response.ok || !publicHttps(response.url)) return null;
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/")) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > 8_000_000) return null;
  const path = `${id}/product.jpg`;
  const uploaded = await supabase.storage.from(CLOSET_BUCKET).upload(path, bytes, { contentType: type, upsert: true });
  if (uploaded.error) return null;
  return path;
}

function publicHttps(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") {
    return null;
  }
  if (privateIp(host)) return null;
  return url;
}

function privateIp(host: string) {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (match) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
}

function meta(html: string, key: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = new Map<string, string>();
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      attrs.set(match[1].toLowerCase(), decode(match[3] ?? match[4] ?? ""));
    }
    const name = (attrs.get("property") || attrs.get("name") || "").toLowerCase();
    if (name === key) return attrs.get("content")?.trim() || null;
  }
  return null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.replace(/\s+/g, " ").trim() : null;
}

function clip(value: string | null, max: number): string | null {
  if (!value) return null;
  return value.length > max ? value.slice(0, max).trim() : value;
}

function numberOrNull(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function browserAgent() {
  return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
}
