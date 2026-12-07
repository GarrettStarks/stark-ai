import { readPhotoCrop, type PhotoCrop } from "@/lib/photo-crop";
import { getSupabase } from "@/lib/supabase/browser";

export const CLOSET_BUCKET = "closet-photos";
export const WEARERS = ["Garrett", "Crystal"] as const;
export type Wearer = (typeof WEARERS)[number];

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
  warranty_info: string | null;
  tags: string[];
  status: string;
  care_notes: string | null;
  storage_location: string | null;
  last_worn_date: string | null;
  wear_count: number;
  notes: string | null;
  bundle_parent_id: string | null;
  lookup_status: string | null;
  lookup_started_at: string | null;
  gift_hidden: boolean;
  gift_hidden_by: string | null;
  created_at: string;
};

const COLUMNS =
  "id, owner_user_id, belongs_to, name, brand, category, subcategory, color, material, hardware_color, size_label, size_brand, style_id, photo_url, source_photo_url, photo_crop, product_url, retailer, order_number, purchase_date, price_paid, retail_value, currency, purchased_by, occasion, return_by, warranty_info, tags, status, care_notes, storage_location, last_worn_date, wear_count, notes, bundle_parent_id, lookup_status, lookup_started_at, gift_hidden, gift_hidden_by, created_at";

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function asItem(row: Record<string, unknown>): ClosetItem {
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
    warranty_info: text(row.warranty_info),
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string") : [],
    status: String(row.status ?? "owned"),
    care_notes: text(row.care_notes),
    storage_location: text(row.storage_location),
    last_worn_date: text(row.last_worn_date),
    wear_count: num(row.wear_count) ?? 0,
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

export async function listClosetItems(): Promise<ClosetItem[]> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_items").select(COLUMNS).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asItem(row as Record<string, unknown>));
}

export async function getClosetItem(id: string): Promise<ClosetItem | null> {
  const supabase = client();
  const { data, error } = await supabase.from("closet_items").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asItem(data as Record<string, unknown>) : null;
}

export async function listBundlePieces(parentId: string): Promise<ClosetItem[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("closet_items")
    .select(COLUMNS)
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
  "warranty_info",
  "storage_location",
  "last_worn_date",
  "care_notes",
  "notes",
] as const;

const DATE_FIELDS = new Set<ClosetField>(["purchase_date", "return_by", "last_worn_date"]);

export type ClosetField = (typeof TEXT_FIELDS)[number] | "price_paid" | "retail_value" | "wear_count" | "tags";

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
  if (key === "price_paid" || key === "retail_value") {
    const cleaned = trimmed.replace(/[^0-9.]/g, "");
    if (!cleaned) return null;
    const number = Number(cleaned);
    if (!Number.isFinite(number)) throw new Error("Enter a number.");
    return number;
  }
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
