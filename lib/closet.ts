import { readPhotoCrop, type PhotoCrop } from "@/lib/photo-crop";
import { getSupabase } from "@/lib/supabase/browser";

export const CLOSET_BUCKET = "closet-photos";
export const RETURN_BUCKET = "closet-return-files";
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
  return_location_id: string | null;
  return_location_name: string | null;
  return_notes: string | null;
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
  "id, owner_user_id, belongs_to, name, brand, category, subcategory, color, material, hardware_color, size_label, size_brand, style_id, photo_url, source_photo_url, photo_crop, product_url, retailer, order_number, purchase_date, price_paid, retail_value, currency, purchased_by, occasion, return_by, return_location_id, return_notes, warranty_info, tags, status, care_notes, storage_location, last_worn_date, wear_count, quantity, notes, bundle_parent_id, lookup_status, lookup_started_at, gift_hidden, gift_hidden_by, created_at";

const ITEM_SELECT = `${COLUMNS}, return_location:closet_dropoff_locations(name)`;

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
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
  const supabase = client();
  const updated = await supabase.from("closet_items").update({ return_location_id: locationId }).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't update that item.");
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
