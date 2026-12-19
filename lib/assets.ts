import { chicagoToday } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase/browser";

export type AssetType = "vehicle" | "equipment" | "home" | "other";
export type AssetKind = "vehicles" | "property" | "personal";
export type TaskStatus = "open" | "done";
export type WishlistStatus = "wanted" | "bought" | "dropped";

export const ASSET_KINDS: { id: AssetKind; label: string }[] = [
  { id: "vehicles", label: "Vehicles" },
  { id: "property", label: "Property" },
  { id: "personal", label: "Personal Items" },
];

export type Asset = {
  id: string;
  name: string;
  assetType: AssetType;
  make: string | null;
  model: string | null;
  year: number | null;
  vinOrSerial: string | null;
  notes: string | null;
  active: boolean;
  owner: string | null;
  currentMileageOrHours: number | null;
  mileageRecordedAt: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  estimatedMarketValue: number | null;
  valueEstimatedAt: string | null;
  address: string | null;
  financeAccountId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MileageLog = {
  id: string;
  assetId: string;
  recordedOn: string;
  mileageOrHours: number;
  notes: string | null;
};

export type ValueLog = {
  id: string;
  assetId: string;
  loggedOn: string;
  estimatedMarketValue: number;
};

export type MaintenanceRecord = {
  id: string;
  assetId: string;
  serviceDate: string;
  serviceType: string;
  mileageOrHours: number | null;
  costUsd: number | null;
  vendor: string | null;
  notes: string | null;
  nextDueDate: string | null;
  nextDueMileageOrHours: number | null;
};

export type MaintenanceTask = {
  id: string;
  assetId: string;
  title: string;
  category: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  dueMileageOrHours: number | null;
  intervalMiles: number | null;
  intervalMonths: number | null;
  estimatedCostUsd: number | null;
  vendor: string | null;
  notes: string | null;
  completedRecordId: string | null;
};

export type AssetWishlistItem = {
  id: string;
  assetId: string;
  name: string;
  notes: string | null;
  estimatedCostUsd: number | null;
  link: string | null;
  priority: string;
  status: string;
};

export type AssetDetail = {
  asset: Asset;
  mileageLogs: MileageLog[];
  valueLogs: ValueLog[];
  records: MaintenanceRecord[];
  tasks: MaintenanceTask[];
  wishlist: AssetWishlistItem[];
};

export type Depreciation = {
  amount: number;
  percent: number;
  annualized: number | null;
};

const ASSET_COLUMNS =
  "id, name, asset_type, make, model, year, vin_or_serial, notes, active, owner, current_mileage_or_hours, mileage_recorded_at, purchase_date, purchase_price, estimated_market_value, value_estimated_at, address, finance_account_id, created_at, updated_at";

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Your account is not connected.");
  return supabase;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function money(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100) / 100;
}

function qty(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 10) / 10;
}

function asType(value: unknown): AssetType {
  if (value === "equipment" || value === "home" || value === "other") return value;
  return "vehicle";
}

export function kindForType(assetType: AssetType): AssetKind {
  if (assetType === "home") return "property";
  if (assetType === "vehicle") return "vehicles";
  return "personal";
}

export function typeForKind(kind: AssetKind): AssetType {
  if (kind === "property") return "home";
  if (kind === "vehicles") return "vehicle";
  return "other";
}

export function financeCategoryFor(asset: Pick<Asset, "assetType">): "vehicles" | "real_estate" | "personal" {
  if (asset.assetType === "vehicle") return "vehicles";
  if (asset.assetType === "home") return "real_estate";
  return "personal";
}

function asAsset(row: Record<string, unknown>): Asset {
  return {
    id: String(row.id),
    name: String(row.name ?? "Asset"),
    assetType: asType(row.asset_type),
    make: text(row.make),
    model: text(row.model),
    year: row.year == null ? null : Number(row.year) || null,
    vinOrSerial: text(row.vin_or_serial),
    notes: text(row.notes),
    active: row.active !== false,
    owner: text(row.owner),
    currentMileageOrHours: qty(row.current_mileage_or_hours),
    mileageRecordedAt: text(row.mileage_recorded_at),
    purchaseDate: text(row.purchase_date),
    purchasePrice: money(row.purchase_price),
    estimatedMarketValue: money(row.estimated_market_value),
    valueEstimatedAt: text(row.value_estimated_at),
    address: text(row.address),
    financeAccountId: text(row.finance_account_id),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export function realizedDepreciation(asset: Pick<Asset, "purchasePrice" | "estimatedMarketValue" | "purchaseDate">): Depreciation | null {
  if (asset.purchasePrice == null || asset.estimatedMarketValue == null || asset.purchasePrice <= 0) return null;
  const amount = Math.round((asset.purchasePrice - asset.estimatedMarketValue) * 100) / 100;
  const percent = Math.round((amount / asset.purchasePrice) * 1000) / 10;
  let annualized: number | null = null;
  if (asset.purchaseDate) {
    const start = Date.parse(`${asset.purchaseDate}T12:00:00Z`);
    const end = Date.parse(`${chicagoToday()}T12:00:00Z`);
    const years = (end - start) / (365.25 * 24 * 60 * 60 * 1000);
    if (years >= 0.08) annualized = Math.round((amount / years) * 100) / 100;
  }
  return { amount, percent, annualized };
}

export function mileageUnit(asset: Pick<Asset, "assetType" | "model" | "name">): string {
  const haystack = `${asset.name} ${asset.model ?? ""}`.toLowerCase();
  if (haystack.includes("rv") || haystack.includes("momentum")) return "mi";
  return asset.assetType === "vehicle" ? "mi" : "hrs";
}

export async function listAssets(includeInactive = false): Promise<Asset[]> {
  const supabase = client();
  let query = supabase.from("assets").select(ASSET_COLUMNS).order("name");
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => asAsset(row as Record<string, unknown>));
}

export async function getAsset(id: string): Promise<Asset | null> {
  const supabase = client();
  const { data, error } = await supabase.from("assets").select(ASSET_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? asAsset(data as Record<string, unknown>) : null;
}

export async function listOpenTasks(): Promise<MaintenanceTask[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("maintenance_tasks")
    .select(
      "id, asset_id, title, category, status, priority, due_date, due_mileage_or_hours, interval_miles, interval_months, estimated_cost_usd, vendor, notes, completed_record_id",
    )
    .eq("status", "open")
    .order("priority")
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map(asTask);
}

function asMileage(row: Record<string, unknown>): MileageLog {
  return {
    id: String(row.id),
    assetId: String(row.asset_id),
    recordedOn: String(row.recorded_on),
    mileageOrHours: qty(row.mileage_or_hours) ?? 0,
    notes: text(row.notes),
  };
}

function asValue(row: Record<string, unknown>): ValueLog {
  return {
    id: String(row.id),
    assetId: String(row.asset_id),
    loggedOn: String(row.logged_on),
    estimatedMarketValue: money(row.estimated_market_value) ?? 0,
  };
}

function asRecord(row: Record<string, unknown>): MaintenanceRecord {
  return {
    id: String(row.id),
    assetId: String(row.asset_id),
    serviceDate: String(row.service_date),
    serviceType: String(row.service_type ?? "Service"),
    mileageOrHours: qty(row.mileage_or_hours),
    costUsd: money(row.cost_usd),
    vendor: text(row.vendor),
    notes: text(row.notes),
    nextDueDate: text(row.next_due_date),
    nextDueMileageOrHours: qty(row.next_due_mileage_or_hours),
  };
}

function asTask(row: Record<string, unknown>): MaintenanceTask {
  return {
    id: String(row.id),
    assetId: String(row.asset_id),
    title: String(row.title ?? "Task"),
    category: text(row.category),
    status: String(row.status ?? "open"),
    priority: String(row.priority ?? "normal"),
    dueDate: text(row.due_date),
    dueMileageOrHours: qty(row.due_mileage_or_hours),
    intervalMiles: qty(row.interval_miles),
    intervalMonths: row.interval_months == null ? null : Number(row.interval_months) || null,
    estimatedCostUsd: money(row.estimated_cost_usd),
    vendor: text(row.vendor),
    notes: text(row.notes),
    completedRecordId: text(row.completed_record_id),
  };
}

function asWish(row: Record<string, unknown>): AssetWishlistItem {
  return {
    id: String(row.id),
    assetId: String(row.asset_id),
    name: String(row.name ?? "Item"),
    notes: text(row.notes),
    estimatedCostUsd: money(row.estimated_cost_usd),
    link: text(row.link),
    priority: String(row.priority ?? "normal"),
    status: String(row.status ?? "wanted"),
  };
}

export async function loadAssetDetail(id: string): Promise<AssetDetail | null> {
  const asset = await getAsset(id);
  if (!asset) return null;
  const supabase = client();
  const [mileage, values, records, tasks, wishlist] = await Promise.all([
    supabase
      .from("asset_mileage_logs")
      .select("id, asset_id, recorded_on, mileage_or_hours, notes")
      .eq("asset_id", id)
      .order("recorded_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("asset_value_logs")
      .select("id, asset_id, logged_on, estimated_market_value")
      .eq("asset_id", id)
      .order("logged_on", { ascending: false }),
    supabase
      .from("maintenance_records")
      .select(
        "id, asset_id, service_date, service_type, mileage_or_hours, cost_usd, vendor, notes, next_due_date, next_due_mileage_or_hours",
      )
      .eq("asset_id", id)
      .order("service_date", { ascending: false }),
    supabase
      .from("maintenance_tasks")
      .select(
        "id, asset_id, title, category, status, priority, due_date, due_mileage_or_hours, interval_miles, interval_months, estimated_cost_usd, vendor, notes, completed_record_id",
      )
      .eq("asset_id", id)
      .order("status")
      .order("created_at", { ascending: false }),
    supabase
      .from("asset_wishlist")
      .select("id, asset_id, name, notes, estimated_cost_usd, link, priority, status")
      .eq("asset_id", id)
      .order("created_at"),
  ]);
  if (mileage.error) throw mileage.error;
  if (values.error) throw values.error;
  if (records.error) throw records.error;
  if (tasks.error) throw tasks.error;
  if (wishlist.error) throw wishlist.error;
  return {
    asset,
    mileageLogs: (mileage.data ?? []).map((row) => asMileage(row as Record<string, unknown>)),
    valueLogs: (values.data ?? []).map((row) => asValue(row as Record<string, unknown>)),
    records: (records.data ?? []).map((row) => asRecord(row as Record<string, unknown>)),
    tasks: (tasks.data ?? []).map((row) => asTask(row as Record<string, unknown>)),
    wishlist: (wishlist.data ?? []).map((row) => asWish(row as Record<string, unknown>)),
  };
}

export type AssetInput = {
  name: string;
  assetType: AssetType;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  vinOrSerial?: string | null;
  notes?: string | null;
  owner?: string | null;
  address?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: number | null;
  estimatedMarketValue?: number | null;
};

function assetBody(input: AssetInput) {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required.");
  return {
    name,
    asset_type: input.assetType,
    make: text(input.make ?? null),
    model: text(input.model ?? null),
    year: input.year && Number.isFinite(input.year) ? Math.round(input.year) : null,
    vin_or_serial: text(input.vinOrSerial ?? null),
    notes: text(input.notes ?? null),
    owner: text(input.owner ?? null),
    address: text(input.address ?? null),
    purchase_date: text(input.purchaseDate ?? null),
    purchase_price: money(input.purchasePrice),
    estimated_market_value: money(input.estimatedMarketValue),
    value_estimated_at: money(input.estimatedMarketValue) != null ? chicagoToday() : null,
  };
}

export async function createAsset(input: AssetInput): Promise<Asset> {
  const supabase = client();
  const body = assetBody(input);
  const { data, error } = await supabase.from("assets").insert({ ...body, active: true }).select(ASSET_COLUMNS).single();
  if (error) throw error;
  const asset = asAsset(data as Record<string, unknown>);
  if (asset.estimatedMarketValue != null) await logAssetValue(asset.id, asset.estimatedMarketValue);
  return asset;
}

export async function updateAsset(id: string, input: Partial<AssetInput> & { active?: boolean }): Promise<Asset> {
  const supabase = client();
  const body: Record<string, unknown> = {};
  if (input.name != null) {
    const name = input.name.trim();
    if (!name) throw new Error("Name is required.");
    body.name = name;
  }
  if (input.assetType) body.asset_type = input.assetType;
  if (input.make !== undefined) body.make = text(input.make);
  if (input.model !== undefined) body.model = text(input.model);
  if (input.year !== undefined) body.year = input.year && Number.isFinite(input.year) ? Math.round(input.year) : null;
  if (input.vinOrSerial !== undefined) body.vin_or_serial = text(input.vinOrSerial);
  if (input.notes !== undefined) body.notes = text(input.notes);
  if (input.owner !== undefined) body.owner = text(input.owner);
  if (input.address !== undefined) body.address = text(input.address);
  if (input.purchaseDate !== undefined) body.purchase_date = text(input.purchaseDate);
  if (input.purchasePrice !== undefined) body.purchase_price = money(input.purchasePrice);
  if (input.active !== undefined) body.active = input.active;
  const { data, error } = await supabase.from("assets").update(body).eq("id", id).select(ASSET_COLUMNS).single();
  if (error) throw error;
  return asAsset(data as Record<string, unknown>);
}

export async function logAssetValue(assetId: string, value: number, day = chicagoToday()): Promise<Asset> {
  const amount = money(value);
  if (amount == null) throw new Error("Enter a valid market value.");
  const supabase = client();
  const { error: logError } = await supabase.from("asset_value_logs").upsert(
    { asset_id: assetId, logged_on: day, estimated_market_value: amount },
    { onConflict: "asset_id,logged_on" },
  );
  if (logError) throw logError;
  const { data, error } = await supabase
    .from("assets")
    .update({ estimated_market_value: amount, value_estimated_at: day })
    .eq("id", assetId)
    .select(ASSET_COLUMNS)
    .single();
  if (error) throw error;
  return asAsset(data as Record<string, unknown>);
}

export async function logMileage(
  assetId: string,
  mileageOrHours: number,
  recordedOn = chicagoToday(),
  notes?: string | null,
): Promise<Asset> {
  const reading = qty(mileageOrHours);
  if (reading == null) throw new Error("Enter a valid mileage reading.");
  const supabase = client();
  const { error: logError } = await supabase.from("asset_mileage_logs").insert({
    asset_id: assetId,
    recorded_on: recordedOn,
    mileage_or_hours: reading,
    notes: text(notes ?? null),
  });
  if (logError) throw logError;
  const { data, error } = await supabase
    .from("assets")
    .update({ current_mileage_or_hours: reading, mileage_recorded_at: recordedOn })
    .eq("id", assetId)
    .select(ASSET_COLUMNS)
    .single();
  if (error) throw error;
  return asAsset(data as Record<string, unknown>);
}

export async function addMaintenanceRecord(input: {
  assetId: string;
  serviceDate?: string;
  serviceType: string;
  mileageOrHours?: number | null;
  costUsd?: number | null;
  vendor?: string | null;
  notes?: string | null;
  nextDueDate?: string | null;
  nextDueMileageOrHours?: number | null;
}): Promise<MaintenanceRecord> {
  const serviceType = input.serviceType.trim();
  if (!serviceType) throw new Error("Service type is required.");
  const supabase = client();
  const { data, error } = await supabase
    .from("maintenance_records")
    .insert({
      asset_id: input.assetId,
      service_date: input.serviceDate || chicagoToday(),
      service_type: serviceType,
      mileage_or_hours: qty(input.mileageOrHours),
      cost_usd: money(input.costUsd),
      vendor: text(input.vendor ?? null),
      notes: text(input.notes ?? null),
      next_due_date: text(input.nextDueDate ?? null),
      next_due_mileage_or_hours: qty(input.nextDueMileageOrHours),
    })
    .select(
      "id, asset_id, service_date, service_type, mileage_or_hours, cost_usd, vendor, notes, next_due_date, next_due_mileage_or_hours",
    )
    .single();
  if (error) throw error;
  if (input.mileageOrHours != null) {
    await supabase
      .from("assets")
      .update({
        current_mileage_or_hours: qty(input.mileageOrHours),
        mileage_recorded_at: input.serviceDate || chicagoToday(),
      })
      .eq("id", input.assetId);
  }
  return asRecord(data as Record<string, unknown>);
}

export async function addMaintenanceTask(input: {
  assetId: string;
  title: string;
  category?: string | null;
  priority?: string;
  dueDate?: string | null;
  dueMileageOrHours?: number | null;
  notes?: string | null;
}): Promise<MaintenanceTask> {
  const title = input.title.trim();
  if (!title) throw new Error("Task title is required.");
  const supabase = client();
  const { data, error } = await supabase
    .from("maintenance_tasks")
    .insert({
      asset_id: input.assetId,
      title,
      category: text(input.category ?? null),
      status: "open",
      priority: input.priority?.trim() || "normal",
      due_date: text(input.dueDate ?? null),
      due_mileage_or_hours: qty(input.dueMileageOrHours),
      notes: text(input.notes ?? null),
    })
    .select(
      "id, asset_id, title, category, status, priority, due_date, due_mileage_or_hours, interval_miles, interval_months, estimated_cost_usd, vendor, notes, completed_record_id",
    )
    .single();
  if (error) throw error;
  return asTask(data as Record<string, unknown>);
}

export async function completeMaintenanceTask(
  task: MaintenanceTask,
  input?: { serviceDate?: string; mileageOrHours?: number | null; costUsd?: number | null; notes?: string | null },
): Promise<void> {
  const record = await addMaintenanceRecord({
    assetId: task.assetId,
    serviceDate: input?.serviceDate,
    serviceType: task.title,
    mileageOrHours: input?.mileageOrHours ?? task.dueMileageOrHours,
    costUsd: input?.costUsd ?? task.estimatedCostUsd,
    vendor: task.vendor,
    notes: input?.notes ?? task.notes,
  });
  const supabase = client();
  const { error } = await supabase
    .from("maintenance_tasks")
    .update({ status: "done", completed_record_id: record.id })
    .eq("id", task.id);
  if (error) throw error;
}

export async function addWishlistItem(input: {
  assetId: string;
  name: string;
  notes?: string | null;
  estimatedCostUsd?: number | null;
  link?: string | null;
}): Promise<AssetWishlistItem> {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required.");
  const supabase = client();
  const { data, error } = await supabase
    .from("asset_wishlist")
    .insert({
      asset_id: input.assetId,
      name,
      notes: text(input.notes ?? null),
      estimated_cost_usd: money(input.estimatedCostUsd),
      link: text(input.link ?? null),
      status: "wanted",
    })
    .select("id, asset_id, name, notes, estimated_cost_usd, link, priority, status")
    .single();
  if (error) throw error;
  return asWish(data as Record<string, unknown>);
}

export async function setWishlistStatus(id: string, status: WishlistStatus): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from("asset_wishlist").update({ status }).eq("id", id);
  if (error) throw error;
}
