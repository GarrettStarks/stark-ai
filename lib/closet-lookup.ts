import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decode as decodeJpeg } from "jpeg-js";
import { CLOSET_BUCKET } from "@/lib/closet";

const STALE_MS = 2 * 60 * 1000;
const PAGE_LIMIT = 3;
const VISUAL_LIMIT = 6;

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
    const bytes = Buffer.from(await downloaded.data.arrayBuffer());
    const draft = await findProduct(key, bytes, row.belongs_to);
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
      ...(photo ? { photo_url: photo, photo_crop: null } : {}),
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
): Promise<{ source_photo_url: string | null; photo_url: string | null; belongs_to: string } | null> {
  const { data: row, error } = await supabase
    .from("closet_items")
    .select("lookup_status, lookup_started_at, source_photo_url, photo_url, belongs_to")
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
  return { source_photo_url: row.source_photo_url, photo_url: row.photo_url, belongs_to: row.belongs_to ?? "" };
}

async function finish(supabase: SupabaseClient, id: string, patch: Record<string, unknown>) {
  await supabase.from("closet_items").update(patch).eq("id", id).eq("lookup_status", "processing");
}

function objectPath(value: string) {
  return value.replace(/^closet-photos\//, "");
}

async function findProduct(key: string, bytes: Buffer, wearer: string): Promise<(Draft & { pageUrl: string }) | null> {
  const seen = await describePhoto(key, bytes.toString("base64"));
  const exact = await firstProduct(seen.pages);
  if (exact?.name) return exact;
  const query = visualQuery(seen, bytes, wearer);
  if (!query) return null;
  const pages = await searchWeb(query.text);
  const ranked = await bestProduct(pages, query.brands, query.words);
  if (!ranked) return null;
  if (!ranked.brand && query.brands[0]) ranked.brand = query.brands[0];
  if (!ranked.color && query.color) ranked.color = query.color;
  if (!ranked.material && query.words.includes("denim")) ranked.material = "Denim";
  if (!ranked.category) ranked.category = query.words.includes("bag") ? "Bags" : "Clothing";
  return ranked;
}

type Seen = {
  pages: string[];
  logos: string[];
  labels: { name: string; score: number }[];
  text: string;
  objects: string[];
};

async function describePhoto(key: string, image: string): Promise<Seen> {
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          image: { content: image },
          features: [
            { type: "WEB_DETECTION", maxResults: 8 },
            { type: "LOGO_DETECTION", maxResults: 3 },
            { type: "LABEL_DETECTION", maxResults: 15 },
            { type: "DOCUMENT_TEXT_DETECTION" },
            { type: "OBJECT_LOCALIZATION", maxResults: 5 },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Vision search failed.");
  const payload = (await response.json()) as {
    responses?: {
      error?: { message?: string };
      webDetection?: { pagesWithMatchingImages?: { url?: string }[] };
      logoAnnotations?: { description?: string; score?: number }[];
      labelAnnotations?: { description?: string; score?: number }[];
      fullTextAnnotation?: { text?: string };
      localizedObjectAnnotations?: { name?: string }[];
    }[];
  };
  const result = payload.responses?.[0];
  if (result?.error) throw new Error(result.error.message || "Vision search failed.");
  const pages: string[] = [];
  for (const page of result?.webDetection?.pagesWithMatchingImages ?? []) {
    if (!page.url || pages.includes(page.url) || !publicHttps(page.url)) continue;
    pages.push(page.url);
    if (pages.length === PAGE_LIMIT) break;
  }
  return {
    pages,
    logos: (result?.logoAnnotations ?? []).filter((logo) => (logo.score ?? 0) >= 0.7 && logo.description).map((logo) => logo.description as string),
    labels: (result?.labelAnnotations ?? [])
      .filter((label) => label.description)
      .map((label) => ({ name: label.description as string, score: label.score ?? 0 })),
    text: result?.fullTextAnnotation?.text ?? "",
    objects: (result?.localizedObjectAnnotations ?? []).map((item) => item.name ?? "").filter(Boolean),
  };
}

const LABEL_WORDS: Record<string, string> = {
  denim: "denim",
  "dress shirt": "shirt",
  "active shirt": "shirt",
  zipper: "quarter zip",
  jeans: "jeans",
  jacket: "jacket",
  coat: "coat",
  sweater: "sweater",
  shoe: "shoes",
  sneaker: "sneakers",
  bag: "bag",
  dress: "dress",
  skirt: "skirt",
  pants: "pants",
  shorts: "shorts",
  hoodie: "hoodie",
  polo: "polo",
  blazer: "blazer",
};

const LABEL_NOISE = new Set(["loose", "coupe", "lache", "buelto", "cotton", "polyester", "nylon", "made", "size", "medium", "small", "large", "denim"]);

function visualQuery(seen: Seen, bytes: Buffer, wearer: string): { text: string; brands: string[]; words: string[]; color: string | null } | null {
  const brands = seen.logos.length ? seen.logos.slice(0, 1) : labelBrands(seen.text);
  if (!brands.length) return null;
  const words = clothingWords(seen);
  if (words.includes("jacket") || words.includes("coat")) {
    const zip = words.indexOf("quarter zip");
    if (zip >= 0) words.splice(zip, 1);
  }
  const pixels = readPixels(bytes);
  const color = pixels ? colorName(sample(pixels, [0.35, 0.4, 0.65, 0.7])) : null;
  const shirt = words.includes("shirt") || (seen.objects.includes("Top") && !seen.objects.includes("Outerwear"));
  const sleeve = shirt && pixels && shortSleeves(pixels) ? "short sleeve" : null;
  const whose = wearer === "Garrett" ? "men's" : wearer === "Crystal" ? "women's" : null;
  const parts = [whose, brands[0], color, ...words, sleeve].filter((part): part is string => Boolean(part));
  return { text: parts.join(" "), brands, words: [...words, ...(sleeve ? [sleeve] : [])], color };
}

function labelBrands(text: string): string[] {
  for (const line of text.split(/\n/)) {
    for (const word of line.trim().split(/\s+/)) {
      const clean = word.replace(/[^A-Za-z]/g, "");
      if (clean.length < 5 || clean.length > 20 || clean !== clean.toUpperCase()) continue;
      if (LABEL_NOISE.has(clean.toLowerCase())) continue;
      return [clean[0] + clean.slice(1).toLowerCase()];
    }
  }
  return [];
}

function clothingWords(seen: Seen): string[] {
  const words: string[] = [];
  for (const label of seen.labels) {
    const min = label.name.toLowerCase() === "zipper" ? 0.6 : 0.75;
    if (label.score < min) continue;
    const word = LABEL_WORDS[label.name.toLowerCase()];
    if (word && !words.includes(word)) words.push(word);
  }
  return words;
}

type Rgb = { r: number; g: number; b: number };
type Pixels = { data: Uint8Array; width: number; height: number };

function readPixels(bytes: Buffer): Pixels | null {
  try {
    const decoded = decodeJpeg(bytes, { useTArray: true, tolerantDecoding: true });
    if (!decoded.width || !decoded.height) return null;
    return { data: decoded.data, width: decoded.width, height: decoded.height };
  } catch {
    return null;
  }
}

function sample(pixels: Pixels, box: [number, number, number, number]): Rgb {
  const x0 = Math.max(0, Math.floor(box[0] * pixels.width));
  const y0 = Math.max(0, Math.floor(box[1] * pixels.height));
  const x1 = Math.min(pixels.width, Math.max(x0 + 1, Math.floor(box[2] * pixels.width)));
  const y1 = Math.min(pixels.height, Math.max(y0 + 1, Math.floor(box[3] * pixels.height)));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < y1; y += 4) {
    for (let x = x0; x < x1; x += 4) {
      const i = (y * pixels.width + x) * 4;
      r += pixels.data[i];
      g += pixels.data[i + 1];
      b += pixels.data[i + 2];
      n++;
    }
  }
  return { r: r / n, g: g / n, b: b / n };
}

function shortSleeves(pixels: Pixels): boolean {
  const background = sample(pixels, [0, 0, 0.12, 0.12]);
  const garment = sample(pixels, [0.35, 0.4, 0.65, 0.7]);
  const nearerBackground = (region: Rgb) => distance(region, background) < distance(region, garment);
  const shoulders = [sample(pixels, [0.02, 0.28, 0.16, 0.42]), sample(pixels, [0.84, 0.28, 0.98, 0.42])];
  const lows = [sample(pixels, [0.02, 0.62, 0.16, 0.82]), sample(pixels, [0.84, 0.62, 0.98, 0.82])];
  return shoulders.some((region) => !nearerBackground(region)) && lows.every(nearerBackground);
}

function distance(a: Rgb, b: Rgb) {
  return (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
}

function colorName(rgb: Rgb): string | null {
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  const light = (max + min) / 2;
  const span = max - min;
  const sat = span === 0 ? 0 : light > 127.5 ? span / (510 - max - min) : span / (max + min);
  if (sat < 0.15) {
    if (light < 55) return "black";
    if (light > 210) return "white";
    return null;
  }
  const hue = max === rgb.r ? ((rgb.g - rgb.b) / span) % 6 : max === rgb.g ? (rgb.b - rgb.r) / span + 2 : (rgb.r - rgb.g) / span + 4;
  const deg = (hue * 60 + 360) % 360;
  if (deg < 20 || deg >= 345) return "red";
  if (deg < 45) return "orange";
  if (deg < 70) return "yellow";
  if (deg < 160) return "green";
  if (deg < 250) return "blue";
  if (deg < 320) return "purple";
  return "pink";
}

async function searchWeb(query: string, limit = VISUAL_LIMIT): Promise<string[]> {
  const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
    headers: { accept: "text/html", "user-agent": browserAgent() },
  });
  if (!response.ok) return [];
  const html = await response.text();
  const pages: string[] = [];
  for (const match of html.matchAll(/class="result__a" href="([^"]+)"/g)) {
    let href = decode(match[1]);
    const wrapped = href.match(/[?&]uddg=([^&]+)/);
    if (wrapped) {
      try {
        href = decodeURIComponent(wrapped[1]);
      } catch {
        continue;
      }
    }
    if (!usefulPage(href) || pages.includes(href)) continue;
    pages.push(href);
  }
  pages.sort((a, b) => productRank(a) - productRank(b));
  return pages.slice(0, limit);
}

export type ProductHit = {
  name: string;
  brand: string | null;
  retailer: string | null;
  price: number | null;
  currency: string | null;
  image: string | null;
  pageUrl: string;
};

export async function searchClosetProducts(query: string): Promise<ProductHit[]> {
  const text = query.trim().replace(/\s+/g, " ");
  const direct = pastedPage(text);
  if (direct) {
    const html = await readHtml(direct);
    if (!html) throw new Error("Couldn't open that link.");
    const draft = productFromHtml(html.html, html.finalUrl, true);
    if (!draft?.name) throw new Error("Couldn't find a product on that page.");
    return [toHit(draft, html.finalUrl.toString())];
  }
  if (looksLikeLink(text)) throw new Error("That product link is not usable.");
  if (text.length < 2 || text.length > 200) return [];
  const pages = await searchWeb(text, 8);
  const words = text.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
  const hits = await Promise.all(
    pages.map(async (page) => {
      const url = publicHttps(page);
      if (!url) return null;
      try {
        const html = await readHtml(url);
        if (!html) return null;
        const draft = productFromHtml(html.html, html.finalUrl, true);
        if (!draft?.name) return null;
        const pageUrl = html.finalUrl.toString();
        return { hit: toHit(draft, pageUrl), score: rankQuery(draft, pageUrl, words) };
      } catch {
        return null;
      }
    }),
  );
  return hits
    .filter((entry): entry is { hit: ProductHit; score: number } => Boolean(entry))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.hit);
}

function toHit(draft: Draft, pageUrl: string): ProductHit {
  return {
    name: draft.name ?? "",
    brand: draft.brand,
    retailer: draft.retailer,
    price: draft.price,
    currency: draft.currency,
    image: draft.image,
    pageUrl,
  };
}

function rankQuery(draft: Draft, pageUrl: string, words: string[]) {
  const hay = `${draft.name ?? ""} ${draft.brand ?? ""} ${draft.retailer ?? ""} ${pageUrl}`.toLowerCase();
  return words.reduce((score, word) => score + (hay.includes(word) ? 1 : 0), 0);
}

function looksLikeLink(value: string) {
  return /^https?:\/\//i.test(value) || /^(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(value);
}

function pastedPage(value: string): URL | null {
  if (!value || /\s/.test(value) || !looksLikeLink(value)) return null;
  let text = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  text = text.replace(/[),.;]+$/, "");
  try {
    const url = new URL(text);
    if (url.protocol === "http:") url.protocol = "https:";
    return publicHttps(url.toString());
  } catch {
    return null;
  }
}

export async function replaceClosetProduct(id: string, accessToken: string, pageUrl: string): Promise<void> {
  const url = pastedPage(pageUrl.trim()) ?? publicHttps(pageUrl);
  if (!url) throw new Error("That product link is not usable.");
  const supabase = authed(accessToken);
  const { data: row, error } = await supabase
    .from("closet_items")
    .select("status, source_photo_url, lookup_status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("That item is not in the closet.");
  if (row.status === "ordered" || row.status === "shipped") throw new Error("That item is still on order.");
  if (row.lookup_status === "processing") throw new Error("Wait for the current search to finish.");
  if (row.lookup_status !== "found" && row.lookup_status !== "not_found" && row.lookup_status !== "manual" && row.lookup_status !== "failed") {
    throw new Error("Change the product on an item added from the closet.");
  }
  const html = await readHtml(url);
  if (!html) throw new Error("Couldn't open that product page.");
  const draft = productFromHtml(html.html, html.finalUrl, true);
  if (!draft?.name) throw new Error("Couldn't read a product from that page.");
  const photo = draft.image ? await storeProductImage(supabase, id, draft.image) : null;
  const patch: Record<string, unknown> = {
    lookup_status: "found",
    name: draft.name,
    brand: draft.brand,
    category: draft.category,
    color: draft.color,
    material: draft.material,
    retailer: draft.retailer,
    product_url: html.finalUrl.toString(),
    retail_value: draft.price,
    ...(draft.currency ? { currency: draft.currency } : {}),
    ...(photo ? { photo_url: photo, photo_crop: null } : row.source_photo_url ? { photo_url: row.source_photo_url, photo_crop: null } : {}),
    ...(row.status === "processing" ? { status: "owned" } : {}),
  };
  const updated = await supabase.from("closet_items").update(patch).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that item.");
}

function usefulPage(value: string) {
  const url = publicHttps(value);
  if (!url) return false;
  if (/(^|\.)(duckduckgo|google|amazon|ebay|pinterest|instagram|facebook|youtube|poshmark|mercari|depop|etsy|grailed|vinted)\.com$/.test(url.hostname)) return false;
  return !/\/collections\/|\/search|\/brand\/|\/c\//.test(url.pathname.toLowerCase());
}

function productRank(value: string) {
  return /\/products?\/|\/p\/|\/prd-|\/ip\//i.test(value) ? 0 : 1;
}

async function bestProduct(
  pages: string[],
  brands: string[],
  words: string[],
): Promise<(Draft & { pageUrl: string }) | null> {
  let best: (Draft & { pageUrl: string }) | null = null;
  let bestScore = -1;
  for (const page of pages) {
    const url = publicHttps(page);
    if (!url) continue;
    try {
      const html = await readHtml(url);
      if (!html) continue;
      const draft = productFromHtml(html.html, html.finalUrl);
      if (!draft?.name) continue;
      const score = rankProduct(draft, html.finalUrl.toString(), brands, words);
      if (score > bestScore) {
        best = { ...draft, pageUrl: html.finalUrl.toString() };
        bestScore = score;
      }
    } catch {
      continue;
    }
  }
  return best;
}

function rankProduct(draft: Draft, pageUrl: string, brands: string[], words: string[]) {
  const hay = `${draft.name ?? ""} ${draft.brand ?? ""} ${draft.retailer ?? ""} ${pageUrl}`.toLowerCase();
  const host = (() => {
    try {
      return new URL(pageUrl).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (!brands.some((brand) => hay.includes(brand.toLowerCase()) || hay.includes(brand.toLowerCase().replace(/\s+/g, "")))) return -1;
  const overlap = words.reduce((score, word) => score + (hay.includes(word.toLowerCase()) ? 1 : 0), 0);
  const official = brands.some((brand) => host.includes(brand.toLowerCase().replace(/\s+/g, ""))) ? 3 : 0;
  return overlap + official;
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

function productFromHtml(html: string, pageUrl: URL, loose = false): Draft | null {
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
    if (!chosen.image) {
      const image = meta(html, "og:image");
      if (image) chosen.image = absolute(image, pageUrl);
    }
    return chosen;
  }
  const heading = title || (loose ? documentTitle(html) : null);
  const productPath = /\/products?\/|\/p\/|\/prd-|\/ip\/|\/dp\/|\/gp\/product\//i.test(pageUrl.pathname);
  const ogProduct = (meta(html, "og:type") ?? "").toLowerCase() === "product";
  if (!heading || (!loose && !ogProduct && !productPath)) return null;
  const image = meta(html, "og:image");
  const price = numberOrNull(meta(html, "product:price:amount"));
  return {
    name: clip(heading, 200),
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

function documentTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return null;
  const title = decode(match[1]).replace(/\s+/g, " ").trim();
  return title || null;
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
  const trimmed = value.trim().replace(/^(https?)\s*:\s*\/\s*\//i, "$1://");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed, pageUrl);
    if (url.protocol === "http:") url.protocol = "https:";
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
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(Number(num)));
}

function browserAgent() {
  return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
}
