import type { AssetType } from "@/lib/assets";
import { chicagoToday } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase/browser";

export type PlanStatus = "planned" | "acquired" | "dropped";
export type MilestoneKind = "income" | "net_worth";
export type PlanMediaKind = "image" | "video" | "html";

export const PLAN_MEDIA_BUCKET = "asset-plan-media";
export const PLAN_MEDIA_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);
export const PLAN_MEDIA_MAX_BYTES = 52_428_800;

export type AssetPlan = {
  id: string;
  name: string;
  assetType: AssetType;
  make: string | null;
  model: string | null;
  targetPrice: number | null;
  targetDate: string | null;
  acquisitionPlan: string | null;
  notes: string | null;
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
};

export type PlanMilestone = {
  id: string;
  planId: string;
  kind: MilestoneKind;
  label: string | null;
  targetAmount: number;
  currentAmount: number | null;
  targetDate: string | null;
  reachedAt: string | null;
  sortOrder: number;
};

export type PlanMedia = {
  id: string;
  planId: string;
  kind: PlanMediaKind;
  storagePath: string | null;
  embedPath: string | null;
  fileName: string | null;
  contentType: string | null;
  byteSize: number | null;
  sortOrder: number;
  isCover: boolean;
  url: string | null;
};

export type PlanSummary = AssetPlan & {
  cover: PlanMedia | null;
  milestoneCount: number;
};

export type PlanDetail = {
  plan: AssetPlan;
  milestones: PlanMilestone[];
  media: PlanMedia[];
};

export type PlanInput = {
  name: string;
  assetType: AssetType;
  make?: string | null;
  model?: string | null;
  targetPrice?: number | null;
  targetDate?: string | null;
  acquisitionPlan?: string | null;
  notes?: string | null;
};

const PLAN_COLUMNS =
  "id, name, asset_type, make, model, target_price, target_date, acquisition_plan, notes, status, created_at, updated_at";
const MILESTONE_COLUMNS =
  "id, plan_id, kind, label, target_amount, current_amount, target_date, reached_at, sort_order";
const MEDIA_COLUMNS =
  "id, plan_id, kind, storage_path, embed_path, file_name, content_type, byte_size, sort_order, is_cover";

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

function asType(value: unknown): AssetType {
  if (value === "equipment" || value === "home" || value === "other") return value;
  return "vehicle";
}

function asStatus(value: unknown): PlanStatus {
  if (value === "acquired" || value === "dropped") return value;
  return "planned";
}

function asPlan(row: Record<string, unknown>): AssetPlan {
  return {
    id: String(row.id),
    name: String(row.name ?? "Plan"),
    assetType: asType(row.asset_type),
    make: text(row.make),
    model: text(row.model),
    targetPrice: money(row.target_price),
    targetDate: text(row.target_date),
    acquisitionPlan: text(row.acquisition_plan),
    notes: text(row.notes),
    status: asStatus(row.status),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function asMilestone(row: Record<string, unknown>): PlanMilestone {
  return {
    id: String(row.id),
    planId: String(row.plan_id),
    kind: row.kind === "income" ? "income" : "net_worth",
    label: text(row.label),
    targetAmount: money(row.target_amount) ?? 0,
    currentAmount: money(row.current_amount),
    targetDate: text(row.target_date),
    reachedAt: text(row.reached_at),
    sortOrder: Number(row.sort_order ?? 0) || 0,
  };
}

function asMedia(row: Record<string, unknown>, url: string | null): PlanMedia {
  const kind: PlanMediaKind = row.kind === "video" ? "video" : row.kind === "html" ? "html" : "image";
  return {
    id: String(row.id),
    planId: String(row.plan_id),
    kind,
    storagePath: text(row.storage_path),
    embedPath: text(row.embed_path),
    fileName: text(row.file_name),
    contentType: text(row.content_type),
    byteSize: row.byte_size == null ? null : Number(row.byte_size) || null,
    sortOrder: Number(row.sort_order ?? 0) || 0,
    isCover: Boolean(row.is_cover),
    url: kind === "html" ? text(row.embed_path) : url,
  };
}

export function planCover(media: PlanMedia[]): PlanMedia | null {
  return media.find((item) => item.isCover) ?? media[0] ?? null;
}

async function withMediaUrls(rows: Record<string, unknown>[]): Promise<PlanMedia[]> {
  const paths = rows.map((row) => text(row.storage_path)).filter((path): path is string => Boolean(path));
  const urls = new Map<string, string>();
  if (paths.length) {
    const signed = await client().storage.from(PLAN_MEDIA_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const row of signed.data ?? []) {
      if (row.path && row.signedUrl) urls.set(row.path, row.signedUrl);
    }
  }
  return rows.map((row) => asMedia(row, urls.get(String(row.storage_path ?? "")) ?? null));
}

function planBody(input: PlanInput) {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required.");
  return {
    name,
    asset_type: input.assetType,
    make: text(input.make ?? null),
    model: text(input.model ?? null),
    target_price: money(input.targetPrice),
    target_date: text(input.targetDate ?? null),
    acquisition_plan: text(input.acquisitionPlan ?? null),
    notes: text(input.notes ?? null),
  };
}

export function milestoneProgress(
  milestone: PlanMilestone,
  netWorth: number | null,
): { current: number | null; ratio: number; reached: boolean } {
  const current =
    milestone.kind === "net_worth" ? netWorth : milestone.currentAmount;
  const reached =
    Boolean(milestone.reachedAt) || (current != null && current >= milestone.targetAmount);
  const ratio =
    current == null || milestone.targetAmount <= 0
      ? reached
        ? 1
        : 0
      : Math.max(0, Math.min(1, current / milestone.targetAmount));
  return { current, ratio, reached };
}

export async function listPlans(): Promise<PlanSummary[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("asset_plans")
    .select(PLAN_COLUMNS)
    .eq("status", "planned")
    .order("target_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  const plans = (data ?? []).map((row) => asPlan(row as Record<string, unknown>));
  if (!plans.length) return [];
  const ids = plans.map((plan) => plan.id);
  const [media, milestones] = await Promise.all([
    supabase.from("asset_plan_media").select(MEDIA_COLUMNS).in("plan_id", ids).order("sort_order").order("created_at"),
    supabase.from("asset_plan_milestones").select("id, plan_id").in("plan_id", ids),
  ]);
  if (media.error) throw media.error;
  if (milestones.error) throw milestones.error;
  const mediaRows = await withMediaUrls((media.data ?? []) as Record<string, unknown>[]);
  const mediaByPlan = new Map<string, PlanMedia[]>();
  for (const item of mediaRows) {
    const list = mediaByPlan.get(item.planId) ?? [];
    list.push(item);
    mediaByPlan.set(item.planId, list);
  }
  const counts = new Map<string, number>();
  for (const row of milestones.data ?? []) {
    const planId = String(row.plan_id);
    counts.set(planId, (counts.get(planId) ?? 0) + 1);
  }
  return plans.map((plan) => ({
    ...plan,
    cover: planCover(mediaByPlan.get(plan.id) ?? []),
    milestoneCount: counts.get(plan.id) ?? 0,
  }));
}

export async function loadPlanDetail(id: string): Promise<PlanDetail | null> {
  const supabase = client();
  const { data, error } = await supabase.from("asset_plans").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [milestones, media] = await Promise.all([
    supabase.from("asset_plan_milestones").select(MILESTONE_COLUMNS).eq("plan_id", id).order("sort_order").order("created_at"),
    supabase.from("asset_plan_media").select(MEDIA_COLUMNS).eq("plan_id", id).order("sort_order").order("created_at"),
  ]);
  if (milestones.error) throw milestones.error;
  if (media.error) throw media.error;
  return {
    plan: asPlan(data as Record<string, unknown>),
    milestones: (milestones.data ?? []).map((row) => asMilestone(row as Record<string, unknown>)),
    media: await withMediaUrls((media.data ?? []) as Record<string, unknown>[]),
  };
}

export async function createPlan(input: PlanInput): Promise<AssetPlan> {
  const supabase = client();
  const { data, error } = await supabase
    .from("asset_plans")
    .insert({ ...planBody(input), status: "planned" })
    .select(PLAN_COLUMNS)
    .single();
  if (error) throw error;
  return asPlan(data as Record<string, unknown>);
}

export async function updatePlan(id: string, input: Partial<PlanInput> & { status?: PlanStatus }): Promise<AssetPlan> {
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
  if (input.targetPrice !== undefined) body.target_price = money(input.targetPrice);
  if (input.targetDate !== undefined) body.target_date = text(input.targetDate);
  if (input.acquisitionPlan !== undefined) body.acquisition_plan = text(input.acquisitionPlan);
  if (input.notes !== undefined) body.notes = text(input.notes);
  if (input.status) body.status = input.status;
  const { data, error } = await supabase.from("asset_plans").update(body).eq("id", id).select(PLAN_COLUMNS).single();
  if (error) throw error;
  return asPlan(data as Record<string, unknown>);
}

export async function addMilestone(input: {
  planId: string;
  kind: MilestoneKind;
  label?: string | null;
  targetAmount: number;
  currentAmount?: number | null;
  targetDate?: string | null;
}): Promise<PlanMilestone> {
  const targetAmount = money(input.targetAmount);
  if (targetAmount == null) throw new Error("Enter a valid milestone amount.");
  const supabase = client();
  const { data, error } = await supabase
    .from("asset_plan_milestones")
    .insert({
      plan_id: input.planId,
      kind: input.kind,
      label: text(input.label ?? null),
      target_amount: targetAmount,
      current_amount: input.kind === "income" ? money(input.currentAmount) : null,
      target_date: text(input.targetDate ?? null),
    })
    .select(MILESTONE_COLUMNS)
    .single();
  if (error) throw error;
  return asMilestone(data as Record<string, unknown>);
}

export async function updateMilestone(
  id: string,
  input: { currentAmount?: number | null; reached?: boolean },
): Promise<void> {
  const supabase = client();
  const body: Record<string, unknown> = {};
  if (input.currentAmount !== undefined) body.current_amount = money(input.currentAmount);
  if (input.reached !== undefined) body.reached_at = input.reached ? chicagoToday() : null;
  const { error } = await supabase.from("asset_plan_milestones").update(body).eq("id", id);
  if (error) throw error;
}

export async function removeMilestone(id: string): Promise<void> {
  const supabase = client();
  const { error } = await supabase.from("asset_plan_milestones").delete().eq("id", id);
  if (error) throw error;
}

function mediaKind(type: string): PlanMediaKind | null {
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  return null;
}

export async function addPlanMedia(planId: string, file: File): Promise<PlanMedia> {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  const kind = mediaKind(type);
  if (!kind || !PLAN_MEDIA_TYPES.has(type)) throw new Error("Use a photo or video.");
  if (file.size <= 0 || file.size > PLAN_MEDIA_MAX_BYTES) throw new Error("That file needs to be under 50 MB.");
  const supabase = client();
  const existingCover = await supabase
    .from("asset_plan_media")
    .select("id")
    .eq("plan_id", planId)
    .eq("is_cover", true)
    .limit(1);
  if (existingCover.error) throw existingCover.error;
  const id = crypto.randomUUID();
  const path = `${planId}/${id}`;
  const uploaded = await supabase.storage.from(PLAN_MEDIA_BUCKET).upload(path, file, { contentType: type });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const inserted = await supabase
    .from("asset_plan_media")
    .insert({
      id,
      plan_id: planId,
      kind,
      storage_path: path,
      file_name: file.name.trim() || (kind === "video" ? "Video" : "Photo"),
      content_type: type,
      byte_size: file.size,
      is_cover: !existingCover.data?.length,
    })
    .select(MEDIA_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) {
    await supabase.storage.from(PLAN_MEDIA_BUCKET).remove([path]);
    throw new Error(inserted.error?.message ?? "Couldn't save that file.");
  }
  const signed = await supabase.storage.from(PLAN_MEDIA_BUCKET).createSignedUrl(path, 60 * 60);
  return asMedia(inserted.data as Record<string, unknown>, signed.data?.signedUrl ?? null);
}

export async function setPlanMediaCover(media: PlanMedia): Promise<void> {
  const supabase = client();
  const cleared = await supabase
    .from("asset_plan_media")
    .update({ is_cover: false })
    .eq("plan_id", media.planId)
    .neq("id", media.id);
  if (cleared.error) throw new Error(cleared.error.message);
  const marked = await supabase
    .from("asset_plan_media")
    .update({ is_cover: true })
    .eq("id", media.id)
    .eq("plan_id", media.planId)
    .select("id");
  if (marked.error) throw new Error(marked.error.message);
  if (!marked.data?.length) throw new Error("Could not set that cover.");
}

export async function removePlanMedia(media: PlanMedia): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("asset_plan_media").delete().eq("id", media.id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (media.storagePath) await supabase.storage.from(PLAN_MEDIA_BUCKET).remove([media.storagePath]);
  if (!media.isCover) return;
  const remaining = await supabase
    .from("asset_plan_media")
    .select("id")
    .eq("plan_id", media.planId)
    .order("sort_order")
    .order("created_at")
    .limit(1);
  if (remaining.error) throw new Error(remaining.error.message);
  const nextId = remaining.data?.[0]?.id;
  if (!nextId) return;
  const promoted = await supabase.from("asset_plan_media").update({ is_cover: true }).eq("id", nextId);
  if (promoted.error) throw new Error(promoted.error.message);
}
