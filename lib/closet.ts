import { readPhotoCrop, type PhotoCrop } from "@/lib/photo-crop";
import { getSupabase } from "@/lib/supabase/browser";

export const CLOSET_BUCKET = "closet-photos";
export const RETURN_BUCKET = "closet-return-files";
export const INSPO_BUCKET = "closet-inspo";
export const WEARERS = ["Garrett", "Crystal"] as const;
export type Wearer = (typeof WEARERS)[number];
export type ReturnStatus = "open" | "confirmed";

export type ClosetItem = {
  id: string;
  owner_user_id: string | null;
  belongs_to: string;
  name: string;
  brand: string | null;
  category: string | null;
  subcategory: string | null;
  color: string | null;
  material: string | null;
  hardware_color: string | null;
  size_label: string | null;
  size_brand: string | null;
  style_id: string | null;
  photo_url: string | null;
  source_photo_url: string | null;
  photo_crop: PhotoCrop | null;
  product_url: string | null;
  retailer: string | null;
  order_number: string | null;
  purchase_date: string | null;
  price_paid: number | null;
  retail_value: number | null;
  currency: string | null;
  purchased_by: string | null;
  occasion: string | null;
  return_by: string | null;
  return_location_id: string | null;
  return_location_name: string | null;
  return_notes: string | null;
  return_id: string | null;
  return_code: string | null;
  return_status: ReturnStatus;
  return_archived_at: string | null;
  warranty_info: string | null;
  tags: string[];
  status: string;
  care_notes: string | null;
  storage_location: string | null;
  last_worn_date: string | null;
  wear_count: number;
  quantity: number;
  notes: string | null;
  bundle_parent_id: string | null;
  lookup_status: string | null;
  lookup_started_at: string | null;
  gift_hidden: boolean;
  gift_hidden_by: string | null;
  created_at: string;
};

const COLUMNS =
  "id, owner_user_id, belongs_to, name, brand, category, subcategory, color, material, hardware_color, size_label, size_brand, style_id, photo_url, source_photo_url, photo_crop, product_url, retailer, order_number, purchase_date, price_paid, retail_value, currency, purchased_by, occasion, return_by, return_location_id, return_notes, return_id, warranty_info, tags, status, care_notes, storage_location, last_worn_date, wear_count, quantity, notes, bundle_parent_id, lookup_status, lookup_started_at, gift_hidden, gift_hidden_by, created_at";

const ITEM_SELECT = `${COLUMNS}, return_location:closet_dropoff_locations(name), return_record:closet_returns!closet_items_return_id_fkey(code, status, archived_at)`;

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function embeddedReturn(value: unknown): { code: string | null; status: ReturnStatus; archivedAt: string | null } {
  if (Array.isArray(value)) return embeddedReturn(value[0]);
  if (!value || typeof value !== "object") return { code: null, status: "open", archivedAt: null };
  const row = value as { code?: unknown; status?: unknown; archived_at?: unknown };
  return {
    code: text(row.code),
    status: row.status === "confirmed" ? "confirmed" : "open",
    archivedAt: text(row.archived_at),
  };
}

function embeddedName(value: unknown): string | null {
  if (Array.isArray(value)) return embeddedName(value[0]);
  if (!value || typeof value !== "object") return null;
  const name = (value as { name?: unknown }).name;
  return typeof name === "string" && name.length > 0 ? name : null;
}

function quantityOf(value: unknown): number {
  const number = num(value);
  if (number == null || !Number.isInteger(number) || number < 1) return 1;
  return number;
}

function asItem(row: Record<string, unknown>): ClosetItem {
  const record = embeddedReturn(row.return_record);
  return {
    id: String(row.id),
    owner_user_id: text(row.owner_user_id),
    belongs_to: String(row.belongs_to ?? ""),
    name: String(row.name ?? "New item"),
    brand: text(row.brand),
    category: text(row.category),
    subcategory: text(row.subcategory),
    color: text(row.color),
    material: text(row.material),
    hardware_color: text(row.hardware_color),
    size_label: text(row.size_label),
    size_brand: text(row.size_brand),
    style_id: text(row.style_id),
    photo_url: text(row.photo_url),
    source_photo_url: text(row.source_photo_url),
    photo_crop: readPhotoCrop(row.photo_crop),
    product_url: text(row.product_url),
    retailer: text(row.retailer),
    order_number: text(row.order_number),
    purchase_date: text(row.purchase_date),
    price_paid: num(row.price_paid),
    retail_value: num(row.retail_value),
    currency: text(row.currency),
    purchased_by: text(row.purchased_by),
    occasion: text(row.occasion),
    return_by: text(row.return_by),
    return_location_id: text(row.return_location_id),
    return_location_name: embeddedName(row.return_location),
    return_notes: text(row.return_notes),
    return_id: text(row.return_id),
    return_code: record.code,
    return_status: record.status,
    return_archived_at: record.archivedAt,
    warranty_info: text(row.warranty_info),
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string") : [],
    status: String(row.status ?? "owned"),
    care_notes: text(row.care_notes),
    storage_location: text(row.storage_location),
    last_worn_date: text(row.last_worn_date),
    wear_count: num(row.wear_count) ?? 0,
    quantity: quantityOf(row.quantity),
    notes: text(row.notes),
    bundle_parent_id: text(row.bundle_parent_id),
    lookup_status: text(row.lookup_status),
    lookup_started_at: text(row.lookup_started_at),
    gift_hidden: row.gift_hidden === true,
    gift_hidden_by: text(row.gift_hidden_by),
    created_at: String(row.created_at ?? ""),
  };
}

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Your account is not connected.");
  return supabase;
}

export function remotePhoto(value: string | null): boolean {
  return Boolean(value && /^https?:\/\//i.test(value));
}

function objectPath(value: string) {
  return value.replace(/^closet-photos\//, "");
}

export type WishlistItem = {
  id: string;
  name: string;
  link: string | null;
  image_url: string | null;
  size: string | null;
  price: number | null;
  currency: string;
  season: string | null;
  purpose: string | null;
  notes: string | null;
  gift_hidden: boolean;
  gift_hidden_by: string | null;
  belongs_to: string;
  created_at: string;
};

export function wishlistLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

const WISH_COLUMNS = "id, name, link, image_url, size, price, currency, season, purpose, notes, gift_hidden, gift_hidden_by, belongs_to, created_at";

function asWishlist(row: Record<string, unknown>): WishlistItem {
  return {
    id: String(row.id),
    name: text(row.name) ?? "Wishlist item",
    link: text(row.link),
    image_url: wishlistLink(text(row.image_url)),
    size: text(row.size),
    price: num(row.price),
    currency: text(row.currency) ?? "USD",
    season: text(row.season),
    purpose: text(row.purpose),
    notes: text(row.notes),
    gift_hidden: row.gift_hidden === true,
    gift_hidden_by: text(row.gift_hidden_by),
    belongs_to: text(row.belongs_to) ?? "",
    created_at: String(row.created_at ?? ""),
  };
}

export async function listWishlist(): Promise<WishlistItem[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_wishlist").select(WISH_COLUMNS).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asWishlist(row as Record<string, unknown>));
}

export async function getWishlistItem(id: string): Promise<WishlistItem | null> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_wishlist").select(WISH_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asWishlist(data as Record<string, unknown>) : null;
}

export async function listClosetItems(): Promise<ClosetItem[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_items").select(ITEM_SELECT).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asItem(row as Record<string, unknown>));
}

export async function getClosetItem(id: string): Promise<ClosetItem | null> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_items").select(ITEM_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asItem(data as Record<string, unknown>) : null;
}

export async function listBundlePieces(parentId: string): Promise<ClosetItem[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("closet_items")
    .select(ITEM_SELECT)
    .eq("bundle_parent_id", parentId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asItem(row as Record<string, unknown>));
}

export async function attachToBundle(parentId: string, childIds: string[]): Promise<void> {
  const ids = [...new Set(childIds)].filter((id) => id && id !== parentId);
  if (ids.length === 0) return;
  const supabase = client();
  const { error } = await supabase.from("closet_items").update({ bundle_parent_id: parentId }).in("id", ids);
  if (error) throw new Error(error.message);
}

export async function detachFromBundle(childId: string): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from("closet_items").update({ bundle_parent_id: null }).eq("id", childId);
  if (error) throw new Error(error.message);
}

const CARRIERS: { name: string; pattern: RegExp; href: (number: string) => string }[] = [
  { name: "FedEx", pattern: /FedEx\s+([A-Z0-9]+)/i, href: (number) => `https://www.fedex.com/fedextrack/?trknbr=${number}` },
  { name: "EVRI", pattern: /EVRI\s+([A-Z0-9]+)/i, href: (number) => `https://www.evri.com/track/parcel/${number}/details` },
  { name: "UPS", pattern: /UPS\s+([A-Z0-9]+)/i, href: (number) => `https://www.ups.com/track?tracknum=${number}` },
  { name: "USPS", pattern: /USPS\s+([A-Z0-9]+)/i, href: (number) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${number}` },
  { name: "DHL", pattern: /DHL\s+([A-Z0-9]+)/i, href: (number) => `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${number}` },
];

export function shipmentLink(notes: string | null): { carrier: string; number: string; href: string } | null {
  if (!notes) return null;
  for (const carrier of CARRIERS) {
    const match = notes.match(carrier.pattern);
    if (!match) continue;
    return { carrier: carrier.name, number: match[1], href: carrier.href(match[1]) };
  }
  return null;
}

const TEXT_FIELDS = [
  "name",
  "brand",
  "category",
  "subcategory",
  "color",
  "material",
  "hardware_color",
  "size_label",
  "size_brand",
  "style_id",
  "retailer",
  "order_number",
  "purchase_date",
  "purchased_by",
  "occasion",
  "return_by",
  "return_notes",
  "warranty_info",
  "storage_location",
  "last_worn_date",
  "care_notes",
  "notes",
] as const;

const DATE_FIELDS = new Set<ClosetField>(["purchase_date", "return_by", "last_worn_date"]);

export type ClosetField = (typeof TEXT_FIELDS)[number] | "price_paid" | "retail_value" | "wear_count" | "quantity" | "tags";

export function closetFieldValue(key: ClosetField, value: string): string | number | string[] | null {
  const trimmed = value.trim();
  if (key === "name") {
    if (!trimmed) throw new Error("The name can't be empty.");
    return trimmed;
  }
  if (key === "tags") {
    return trimmed
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  }
  if (key === "wear_count") {
    if (!trimmed) return 0;
    const number = Number(trimmed);
    if (!Number.isInteger(number) || number < 0) throw new Error("Enter a whole number.");
    return number;
  }
  if (key === "quantity") {
    if (!trimmed) return 1;
    const number = Number(trimmed);
    if (!Number.isInteger(number) || number < 1) throw new Error("Enter a quantity of at least 1.");
    return number;
  }
  if (key === "price_paid" || key === "retail_value") {
    const cleaned = trimmed.replace(/[^0-9.]/g, "");
    if (!cleaned) return null;
    const number = Number(cleaned);
    if (!Number.isFinite(number)) throw new Error("Enter a number.");
    return number;
  }
  if (key === "return_notes" && trimmed.length > 2000) throw new Error("Keep the note under 2,000 characters.");
  if (DATE_FIELDS.has(key)) {
    if (!trimmed) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) throw new Error("Use a date like 2026-12-06.");
    return trimmed;
  }
  return trimmed || null;
}

export async function saveClosetField(id: string, key: ClosetField, value: string): Promise<void> {
  const stored = closetFieldValue(key, value);
  const supabase = client();
  const updated = await supabase.from("closet_items").update({ [key]: stored }).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that item.");
}

export async function markClosetWorn(id: string, wearCount: number, day: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Use a date like 2026-12-06.");
  if (!Number.isInteger(wearCount) || wearCount < 0) throw new Error("Enter a whole number.");
  const supabase = client();
  const updated = await supabase.from("closet_items").update({ wear_count: wearCount, last_worn_date: day }).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that item.");
}

export async function savePhotoCrop(id: string, crop: PhotoCrop | null): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from("closet_items").update({ photo_crop: crop }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setClosetStatus(ids: string | string[], status: "owned" | "returned"): Promise<void> {
  const list = [ids].flat();
  if (list.length === 0) return;
  const supabase = client();
  const { error } = await supabase.from("closet_items").update({ status }).in("id", list);
  if (error) throw new Error(error.message);
}

export async function setGiftHidden(ids: string[], hidden: boolean, userId: string): Promise<void> {
  if (ids.length === 0) return;
  const supabase = client();
  const { error } = await supabase
    .from("closet_items")
    .update(hidden ? { gift_hidden: true, gift_hidden_by: userId } : { gift_hidden: false, gift_hidden_by: null })
    .in("id", ids);
  if (error) throw new Error(error.message);
}

export async function setWishlistHidden(ids: string[], hidden: boolean, userId: string): Promise<void> {
  if (ids.length === 0) return;
  const supabase = client();
  const updated = await supabase
    .from("closet_wishlist")
    .update(hidden ? { gift_hidden: true, gift_hidden_by: userId } : { gift_hidden: false, gift_hidden_by: null })
    .in("id", ids)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if ((updated.data?.length ?? 0) !== ids.length) throw new Error("Couldn't update that gift.");
}

export async function removeWishlistItem(id: string): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("closet_wishlist").delete().eq("id", id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that item.");
}

export type InspoBrief = {
  id: string;
  title: string;
  description: string;
  belongs_to: Wearer | null;
  created_at: string;
  updated_at: string;
};

export type InspoFile = {
  id: string;
  inspo_id: string;
  storage_path: string;
  file_name: string;
  content_type: string;
  byte_size: number;
  created_at: string;
  url: string | null;
};

export type InspoLink = {
  id: string;
  inspo_id: string;
  url: string;
  label: string | null;
  created_at: string;
};

export type InspoVote = "up" | "down";

export type InspoProduct = {
  id: string;
  inspo_id: string;
  url: string;
  name: string | null;
  image_url: string | null;
  price: number | null;
  currency: string;
  notes: string | null;
  vote: InspoVote | null;
  vote_note: string | null;
  wishlist_item_id: string | null;
  created_at: string;
};

const INSPO_COLUMNS = "id, title, description, belongs_to, created_at, updated_at";
const INSPO_FILE_COLUMNS = "id, inspo_id, storage_path, file_name, content_type, byte_size, created_at";
const INSPO_LINK_COLUMNS = "id, inspo_id, url, label, created_at";
const INSPO_PRODUCT_COLUMNS = "id, inspo_id, url, name, image_url, price, currency, notes, vote, vote_note, wishlist_item_id, created_at";
const INSPO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function asWearer(value: unknown): Wearer | null {
  return value === "Garrett" || value === "Crystal" ? value : null;
}

function asInspo(row: Record<string, unknown>): InspoBrief {
  return {
    id: String(row.id),
    title: text(row.title) ?? "",
    description: text(row.description) ?? "",
    belongs_to: asWearer(row.belongs_to),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function asInspoFile(row: Record<string, unknown>, url: string | null): InspoFile {
  return {
    id: String(row.id),
    inspo_id: String(row.inspo_id),
    storage_path: String(row.storage_path),
    file_name: String(row.file_name),
    content_type: String(row.content_type),
    byte_size: num(row.byte_size) ?? 0,
    created_at: String(row.created_at ?? ""),
    url,
  };
}

function asInspoLink(row: Record<string, unknown>): InspoLink {
  return {
    id: String(row.id),
    inspo_id: String(row.inspo_id),
    url: text(row.url) ?? "",
    label: text(row.label),
    created_at: String(row.created_at ?? ""),
  };
}

function asVote(value: unknown): InspoVote | null {
  return value === "up" || value === "down" ? value : null;
}

function asInspoProduct(row: Record<string, unknown>): InspoProduct {
  return {
    id: String(row.id),
    inspo_id: String(row.inspo_id),
    url: text(row.url) ?? "",
    name: text(row.name),
    image_url: wishlistLink(text(row.image_url)),
    price: num(row.price),
    currency: text(row.currency) ?? "USD",
    notes: text(row.notes),
    vote: asVote(row.vote),
    vote_note: text(row.vote_note),
    wishlist_item_id: text(row.wishlist_item_id),
    created_at: String(row.created_at ?? ""),
  };
}

export async function listInspo(): Promise<InspoBrief[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_inspo").select(INSPO_COLUMNS).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asInspo(row as Record<string, unknown>));
}

type InspoCoverCandidate = {
  id: string;
  inspoId: string;
  imageUrl: string | null;
  vote: InspoVote | null;
  createdAt: string;
};

export function chooseInspoCovers(rows: InspoCoverCandidate[]): Map<string, string> {
  const ordered = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const covers = new Map<string, string>();
  for (const row of ordered) {
    if (row.vote === "down" || !row.imageUrl || covers.has(row.inspoId)) continue;
    covers.set(row.inspoId, row.imageUrl);
  }
  return covers;
}

export async function listInspoCovers(): Promise<Map<string, string>> {
  const supabase = client();
  const { data, error } = await supabase
    .from("closet_inspo_products")
    .select("id, inspo_id, image_url, vote, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return chooseInspoCovers(
    (data ?? []).map((row) => ({
      id: String(row.id),
      inspoId: String(row.inspo_id),
      imageUrl: wishlistLink(text(row.image_url)),
      vote: asVote(row.vote),
      createdAt: String(row.created_at ?? ""),
    })),
  );
}

export async function createInspo(title: string, description: string, wearer: Wearer): Promise<InspoBrief> {
  const nextTitle = title.trim();
  if (!nextTitle) throw new Error("Add a title.");
  if (nextTitle.length > 160) throw new Error("Keep the title under 160 characters.");
  const next = description.trim();
  if (!next) throw new Error("Add a description.");
  if (next.length > 2000) throw new Error("Keep the description under 2,000 characters.");
  if (!WEARERS.includes(wearer)) throw new Error("Choose Garrett or Crystal.");
  const supabase = client();
  const inserted = await supabase
    .from("closet_inspo")
    .insert({ title: nextTitle, description: next, belongs_to: wearer })
    .select(INSPO_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message ?? "Couldn't save that brief.");
  return asInspo(inserted.data as Record<string, unknown>);
}

export async function getInspo(id: string): Promise<InspoBrief | null> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_inspo").select(INSPO_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asInspo(data as Record<string, unknown>) : null;
}

export async function saveInspoTitle(id: string, title: string): Promise<void> {
  const next = title.trim();
  if (!next) throw new Error("Add a title.");
  if (next.length > 160) throw new Error("Keep the title under 160 characters.");
  const supabase = client();
  const updated = await supabase
    .from("closet_inspo")
    .update({ title: next, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that brief.");
}

export async function saveInspoDescription(id: string, description: string): Promise<void> {
  const next = description.trim();
  if (!next) throw new Error("Add a description.");
  if (next.length > 2000) throw new Error("Keep the description under 2,000 characters.");
  const supabase = client();
  const updated = await supabase
    .from("closet_inspo")
    .update({ description: next, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that brief.");
}

export async function saveInspoWearer(id: string, wearer: Wearer): Promise<void> {
  if (!WEARERS.includes(wearer)) throw new Error("Choose Garrett or Crystal.");
  const supabase = client();
  const updated = await supabase
    .from("closet_inspo")
    .update({ belongs_to: wearer, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that brief.");
}

export async function listInspoFiles(inspoId: string): Promise<InspoFile[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_inspo_files").select(INSPO_FILE_COLUMNS).eq("inspo_id", inspoId).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const signed = await supabase.storage.from(INSPO_BUCKET).createSignedUrls(
    rows.map((row) => String(row.storage_path)),
    60 * 60,
  );
  const byPath = new Map((signed.data ?? []).filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl as string]));
  return rows.map((row) => asInspoFile(row as Record<string, unknown>, byPath.get(String(row.storage_path)) ?? null));
}

export async function addInspoFile(inspoId: string, file: File): Promise<InspoFile> {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!INSPO_TYPES.has(type)) throw new Error("Use a photo.");
  if (file.size <= 0 || file.size > 10_485_760) throw new Error("That photo needs to be under 10 MB.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const id = crypto.randomUUID();
  const path = `${inspoId}/${id}`;
  const uploaded = await supabase.storage.from(INSPO_BUCKET).upload(path, file, { contentType: type });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const inserted = await supabase
    .from("closet_inspo_files")
    .insert({
      id,
      inspo_id: inspoId,
      storage_path: path,
      file_name: fileLabel(file.name, type),
      content_type: type,
      byte_size: file.size,
      created_by: userData.user.id,
    })
    .select(INSPO_FILE_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) {
    await supabase.storage.from(INSPO_BUCKET).remove([path]);
    throw new Error(inserted.error?.message ?? "Couldn't save that photo.");
  }
  const signed = await supabase.storage.from(INSPO_BUCKET).createSignedUrl(path, 60 * 60);
  return asInspoFile(inserted.data as Record<string, unknown>, signed.data?.signedUrl ?? null);
}

export async function removeInspoFile(file: InspoFile): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("closet_inspo_files").delete().eq("id", file.id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that photo.");
  await supabase.storage.from(INSPO_BUCKET).remove([file.storage_path]);
}

export async function listInspoLinks(inspoId: string): Promise<InspoLink[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_inspo_links").select(INSPO_LINK_COLUMNS).eq("inspo_id", inspoId).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asInspoLink(row as Record<string, unknown>));
}

export async function addInspoLink(inspoId: string, url: string, label: string): Promise<InspoLink> {
  const href = wishlistLink(url.trim());
  if (!href) throw new Error("Use a link that starts with http.");
  const nextLabel = label.trim();
  if (nextLabel.length > 80) throw new Error("Keep the label under 80 characters.");
  const supabase = client();
  const inserted = await supabase
    .from("closet_inspo_links")
    .insert({ inspo_id: inspoId, url: href, label: nextLabel || null })
    .select(INSPO_LINK_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message ?? "Couldn't save that link.");
  return asInspoLink(inserted.data as Record<string, unknown>);
}

export async function removeInspoLink(id: string): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("closet_inspo_links").delete().eq("id", id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that link.");
}

export async function listInspoProducts(inspoId: string): Promise<InspoProduct[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_inspo_products").select(INSPO_PRODUCT_COLUMNS).eq("inspo_id", inspoId).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asInspoProduct(row as Record<string, unknown>));
}

export async function setInspoVote(id: string, vote: InspoVote | null): Promise<void> {
  const supabase = client();
  const updated = await supabase
    .from("closet_inspo_products")
    .update({ vote, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't save that vote.");
}

export async function saveInspoVoteNote(id: string, note: string): Promise<void> {
  const next = note.trim();
  if (next.length > 2000) throw new Error("Keep the note under 2,000 characters.");
  const supabase = client();
  const updated = await supabase
    .from("closet_inspo_products")
    .update({ vote_note: next || null, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't save that note.");
}

export async function addInspoToWishlist(product: InspoProduct, wearer: Wearer): Promise<string> {
  if (product.wishlist_item_id) return product.wishlist_item_id;
  const href = wishlistLink(product.url);
  if (!href) throw new Error("That product link can't be saved.");
  let host = "Wishlist item";
  try {
    host = new URL(href).hostname.replace(/^www\./, "");
  } catch {
    host = "Wishlist item";
  }
  const supabase = client();
  const inserted = await supabase
    .from("closet_wishlist")
    .insert({
      name: product.name?.trim() || host,
      link: href,
      image_url: product.image_url,
      price: product.price,
      currency: /^[A-Za-z]{3}$/.test(product.currency) ? product.currency.toUpperCase() : "USD",
      belongs_to: wearer,
      notes: product.notes,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message ?? "Couldn't add that to the wishlist.");
  const wishlistId = String(inserted.data.id);
  const updated = await supabase
    .from("closet_inspo_products")
    .update({ wishlist_item_id: wishlistId, updated_at: new Date().toISOString() })
    .eq("id", product.id)
    .select("id");
  if (updated.error || !updated.data?.length) throw new Error(updated.error?.message ?? "Couldn't remember that wishlist item.");
  return wishlistId;
}

export async function resolvePhoto(value: string | null): Promise<string | null> {
  if (!value) return null;
  if (remotePhoto(value)) return value;
  const supabase = client();
  const { data, error } = await supabase.storage.from(CLOSET_BUCKET).createSignedUrl(objectPath(value), 60 * 60);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function resolvePhotoMap(items: ClosetItem[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const pending: { id: string; path: string }[] = [];
  for (const item of items) {
    if (!item.photo_url) continue;
    if (remotePhoto(item.photo_url)) map.set(item.id, item.photo_url);
    else pending.push({ id: item.id, path: objectPath(item.photo_url) });
  }
  if (pending.length === 0) return map;
  const supabase = client();
  const { data } = await supabase.storage.from(CLOSET_BUCKET).createSignedUrls(
    pending.map((item) => item.path),
    60 * 60,
  );
  const byPath = new Map((data ?? []).filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl]));
  for (const item of pending) {
    const signed = byPath.get(item.path);
    if (signed) map.set(item.id, signed);
  }
  return map;
}

export type ClosetDetails = {
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  color: string;
  material: string;
  hardware_color: string;
  size_label: string;
  retailer: string;
  order_number: string;
  purchase_date: string;
  return_by: string;
  price_paid: string;
  retail_value: string;
  product_url: string;
  occasion: string;
  notes: string;
  tags: string;
  quantity: string;
};

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function amount(value: string, label: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) throw new Error(`Enter a number for ${label}.`);
  return number;
}

export async function saveClosetDetails(id: string, details: ClosetDetails): Promise<void> {
  const supabase = client();
  const { error } = await supabase
    .from("closet_items")
    .update({
      name: details.name.trim() || "New item",
      brand: blank(details.brand),
      category: blank(details.category),
      subcategory: blank(details.subcategory),
      color: blank(details.color),
      material: blank(details.material),
      hardware_color: blank(details.hardware_color),
      size_label: blank(details.size_label),
      retailer: blank(details.retailer),
      order_number: blank(details.order_number),
      purchase_date: blank(details.purchase_date),
      return_by: blank(details.return_by),
      price_paid: amount(details.price_paid, "cost"),
      retail_value: amount(details.retail_value, "est value"),
      product_url: blank(details.product_url),
      occasion: blank(details.occasion),
      notes: blank(details.notes),
      quantity: closetFieldValue("quantity", details.quantity),
      tags: details.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      status: "owned",
      lookup_status: "manual",
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export function closetDateLabel(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function closetDatePast(value: string | null): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return value < today;
}

export type DropoffLocation = { id: string; name: string };

export async function listDropoffLocations(): Promise<DropoffLocation[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_dropoff_locations").select("id, name").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ id: String(row.id), name: String(row.name) }));
}

export async function addDropoffLocation(name: string): Promise<DropoffLocation> {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) throw new Error("Enter a location.");
  if (trimmed.length > 80) throw new Error("Use a shorter location name.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const inserted = await supabase
    .from("closet_dropoff_locations")
    .insert({ name: trimmed, created_by: userData.user.id })
    .select("id, name")
    .single();
  if (!inserted.error && inserted.data) return { id: String(inserted.data.id), name: String(inserted.data.name) };
  if (inserted.error?.code !== "23505") throw new Error(inserted.error?.message ?? "Couldn't add that location.");
  const listed = await listDropoffLocations();
  const found = listed.find((location) => location.name.toLowerCase() === trimmed.toLowerCase());
  if (!found) throw new Error("Couldn't add that location.");
  return found;
}

export async function saveReturnLocation(id: string, locationId: string | null): Promise<void> {
  await saveSharedReturn(id, { return_location_id: locationId });
}

function returnCode(value: string | null): string | null {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  if (trimmed.length > 120) throw new Error("Use a shorter code.");
  return trimmed;
}

export async function saveSharedReturn(
  itemId: string,
  patch: { return_by?: string | null; return_location_id?: string | null; return_notes?: string | null; code?: string | null },
): Promise<void> {
  const supabase = client();
  const current = await supabase.from("closet_items").select("return_id").eq("id", itemId).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  const returnId = text(current.data?.return_id);
  const itemPatch: { return_by?: string | null; return_location_id?: string | null; return_notes?: string | null } = {};
  if ("return_by" in patch) itemPatch.return_by = patch.return_by ?? null;
  if ("return_location_id" in patch) itemPatch.return_location_id = patch.return_location_id ?? null;
  if ("return_notes" in patch) itemPatch.return_notes = patch.return_notes ?? null;
  if ("code" in patch) {
    if (!returnId) throw new Error("This return is not ready yet.");
    const updated = await supabase
      .from("closet_returns")
      .update({ code: returnCode(patch.code ?? null), updated_at: new Date().toISOString() })
      .eq("id", returnId)
      .select("id");
    if (updated.error) throw new Error(updated.error.message);
    if (!updated.data?.length) throw new Error("Couldn't save that code.");
  }
  if (Object.keys(itemPatch).length === 0) return;
  if (!returnId) {
    const updated = await supabase.from("closet_items").update(itemPatch).eq("id", itemId).select("id");
    if (updated.error) throw new Error(updated.error.message);
    if (!updated.data?.length) throw new Error("Couldn't update that return.");
    return;
  }
  const updatedReturn = await supabase
    .from("closet_returns")
    .update({ ...itemPatch, updated_at: new Date().toISOString() })
    .eq("id", returnId)
    .select("id");
  if (updatedReturn.error) throw new Error(updatedReturn.error.message);
  if (!updatedReturn.data?.length) throw new Error("Couldn't update that return.");
  const updatedItems = await supabase.from("closet_items").update(itemPatch).eq("return_id", returnId).select("id");
  if (updatedItems.error) throw new Error(updatedItems.error.message);
  if (!updatedItems.data?.length) throw new Error("Couldn't update that return.");
}

export async function setReturnStatus(returnId: string, status: ReturnStatus): Promise<void> {
  const supabase = client();
  const updated = await supabase
    .from("closet_returns")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", returnId)
    .is("archived_at", null)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (updated.data?.length) return;
  const current = await supabase.from("closet_returns").select("archived_at").eq("id", returnId).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  if (current.data?.archived_at) throw new Error("That return is archived.");
  throw new Error("Couldn't update that return.");
}

export async function archiveReturn(returnId: string): Promise<void> {
  const supabase = client();
  const updated = await supabase
    .from("closet_returns")
    .update({ archived_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", returnId)
    .eq("status", "confirmed")
    .is("archived_at", null)
    .select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Confirm the return before archiving it.");
}

export type ReturnMember = { id: string; name: string };

export async function listReturnMembers(returnId: string): Promise<ReturnMember[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_items").select("id, name").eq("return_id", returnId).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "Item") }));
}

export async function bundleReturns(masterReturnId: string, itemIds: string[], code: string): Promise<void> {
  const nextCode = returnCode(code);
  if (!nextCode) throw new Error("Add the return code.");
  if (itemIds.length === 0) return;
  const supabase = client();
  const master = await supabase.from("closet_returns").select("return_by, return_location_id, return_notes, status, archived_at").eq("id", masterReturnId).maybeSingle();
  if (master.error) throw new Error(master.error.message);
  if (!master.data) throw new Error("Couldn't find that return.");
  if (master.data.archived_at) throw new Error("That return is archived.");
  const sources = await supabase.from("closet_items").select("return_id").in("id", itemIds);
  if (sources.error) throw new Error(sources.error.message);
  const sourceIds = [...new Set((sources.data ?? []).map((row) => text(row.return_id)).filter((id): id is string => Boolean(id) && id !== masterReturnId))];
  let confirmed = master.data.status === "confirmed";
  if (sourceIds.length > 0) {
    const records = await supabase.from("closet_returns").select("status, archived_at").in("id", sourceIds);
    if (records.error) throw new Error(records.error.message);
    if ((records.data ?? []).some((row) => row.archived_at)) throw new Error("That return is archived.");
    if (!confirmed) confirmed = (records.data ?? []).some((row) => row.status === "confirmed");
  }
  const coded = await supabase
    .from("closet_returns")
    .update({ code: nextCode, updated_at: new Date().toISOString() })
    .eq("id", masterReturnId)
    .is("archived_at", null)
    .select("id");
  if (coded.error) throw new Error(coded.error.message);
  if (!coded.data?.length) throw new Error("That return is archived.");
  const stillOpen = await supabase.from("closet_returns").select("archived_at").eq("id", masterReturnId).maybeSingle();
  if (stillOpen.error) throw new Error(stillOpen.error.message);
  if (!stillOpen.data || stillOpen.data.archived_at) throw new Error("That return is archived.");
  if (sourceIds.length > 0) {
    const again = await supabase.from("closet_returns").select("archived_at").in("id", sourceIds);
    if (again.error) throw new Error(again.error.message);
    if ((again.data ?? []).some((row) => row.archived_at)) throw new Error("That return is archived.");
  }
  const promote = confirmed && master.data.status !== "confirmed";
  if (promote) {
    const marked = await supabase
      .from("closet_returns")
      .update({ status: "confirmed", updated_at: new Date().toISOString() })
      .eq("id", masterReturnId)
      .is("archived_at", null)
      .select("id");
    if (marked.error) throw new Error(marked.error.message);
    if (!marked.data?.length) throw new Error("That return is archived.");
  }
  const moved = await supabase
    .from("closet_items")
    .update({
      return_id: masterReturnId,
      return_by: master.data.return_by,
      return_location_id: master.data.return_location_id,
      return_notes: master.data.return_notes,
    })
    .in("id", itemIds)
    .select("id");
  if (moved.error || (moved.data?.length ?? 0) !== itemIds.length) {
    if (promote) {
      await supabase
        .from("closet_returns")
        .update({ status: master.data.status, updated_at: new Date().toISOString() })
        .eq("id", masterReturnId)
        .is("archived_at", null);
    }
    if (moved.error) throw new Error(moved.error.message);
    throw new Error("Couldn't bundle those returns.");
  }
}

export async function separateReturnItem(itemId: string): Promise<string> {
  const supabase = client();
  const current = await supabase.from("closet_items").select("return_id, return_by, return_location_id, return_notes").eq("id", itemId).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  const returnId = text(current.data?.return_id);
  if (!current.data || !returnId) throw new Error("Couldn't separate that item.");
  const siblings = await supabase.from("closet_items").select("id").eq("return_id", returnId);
  if (siblings.error) throw new Error(siblings.error.message);
  if ((siblings.data?.length ?? 0) < 2) throw new Error("This return has one item.");
  const record = await supabase.from("closet_returns").select("status, archived_at").eq("id", returnId).maybeSingle();
  if (record.error) throw new Error(record.error.message);
  const status: ReturnStatus = record.data?.status === "confirmed" ? "confirmed" : "open";
  const created = await supabase
    .from("closet_returns")
    .insert({
      return_by: current.data.return_by,
      return_location_id: current.data.return_location_id,
      return_notes: current.data.return_notes,
      status,
      archived_at: status === "confirmed" ? (record.data?.archived_at ?? null) : null,
    })
    .select("id")
    .single();
  if (created.error || !created.data) throw new Error(created.error?.message ?? "Couldn't separate that item.");
  const nextId = String(created.data.id);
  const moved = await supabase.from("closet_items").update({ return_id: nextId }).eq("id", itemId).select("id");
  if (moved.error) throw new Error(moved.error.message);
  if (!moved.data?.length) throw new Error("Couldn't separate that item.");
  return nextId;
}

const RETURN_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);

export type ClosetReturnFile = {
  id: string;
  item_id: string;
  storage_path: string;
  file_name: string;
  content_type: string;
  byte_size: number;
  created_at: string;
  url: string | null;
};

const FILE_COLUMNS = "id, item_id, storage_path, file_name, content_type, byte_size, created_at";

function asReturnFile(row: Record<string, unknown>, url: string | null): ClosetReturnFile {
  return {
    id: String(row.id),
    item_id: String(row.item_id),
    storage_path: String(row.storage_path),
    file_name: String(row.file_name),
    content_type: String(row.content_type),
    byte_size: num(row.byte_size) ?? 0,
    created_at: String(row.created_at ?? ""),
    url,
  };
}

function fileLabel(name: string, type: string) {
  const base = name.split(/[/\\]/).pop()?.trim();
  const fallback = type === "application/pdf" ? "File" : "Photo";
  return (base || fallback).slice(0, 180);
}

export async function listReturnFiles(itemId: string): Promise<ClosetReturnFile[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_return_files").select(FILE_COLUMNS).eq("item_id", itemId).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const signed = await supabase.storage.from(RETURN_BUCKET).createSignedUrls(
    rows.map((row) => String(row.storage_path)),
    60 * 60,
  );
  const byPath = new Map((signed.data ?? []).filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl as string]));
  return rows.map((row) => asReturnFile(row as Record<string, unknown>, byPath.get(String(row.storage_path)) ?? null));
}

export async function addReturnFile(itemId: string, file: File): Promise<ClosetReturnFile> {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!RETURN_TYPES.has(type)) throw new Error("Use a photo or a PDF.");
  if (file.size <= 0 || file.size > 10_485_760) throw new Error("That file needs to be under 10 MB.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const id = crypto.randomUUID();
  const path = `${itemId}/${id}`;
  const uploaded = await supabase.storage.from(RETURN_BUCKET).upload(path, file, { contentType: type });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const inserted = await supabase
    .from("closet_return_files")
    .insert({
      id,
      item_id: itemId,
      storage_path: path,
      file_name: fileLabel(file.name, type),
      content_type: type,
      byte_size: file.size,
      created_by: userData.user.id,
    })
    .select(FILE_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) {
    await supabase.storage.from(RETURN_BUCKET).remove([path]);
    throw new Error(inserted.error?.message ?? "Couldn't save that file.");
  }
  const signed = await supabase.storage.from(RETURN_BUCKET).createSignedUrl(path, 60 * 60);
  return asReturnFile(inserted.data as Record<string, unknown>, signed.data?.signedUrl ?? null);
}

export async function removeReturnFile(file: ClosetReturnFile): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("closet_return_files").delete().eq("id", file.id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that file.");
  await supabase.storage.from(RETURN_BUCKET).remove([file.storage_path]);
}
