import type { User } from "@supabase/supabase-js";
import { addDays, chicagoToday, dateAtNoon, daysInMonth } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase/browser";

export const PROJECT_BUCKET = "project-files";
export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const TASK_COLUMNS =
  "id, owner_user_id, project_id, title, notes, appear_on, recurrence_freq, recurrence_interval, recurrence_weekdays, completed_at, last_completed_at, created_at, updated_at";
const PROJECT_COLUMNS = "id, owner_user_id, title, created_at, updated_at";
const BLOCK_COLUMNS = "id, project_id, kind, position, body, updated_at";
const FILE_COLUMNS = "id, project_id, block_id, storage_path, file_name, content_type, byte_size, created_at";
const FILE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);

export type RecurrenceFreq = "daily" | "weekly" | "monthly" | "yearly";
export type BlockKind = "heading" | "note" | "photos" | "files" | "tasks";

export type MemberProfile = {
  id: string;
  displayName: string;
  email: string;
};

export type Task = {
  id: string;
  ownerUserId: string;
  projectId: string | null;
  title: string;
  notes: string;
  appearOn: string | null;
  recurrenceFreq: RecurrenceFreq | null;
  recurrenceInterval: number;
  recurrenceWeekdays: number[];
  completedAt: string | null;
  lastCompletedAt: string | null;
  createdAt: string;
  sharedWith: string[];
};

export type Project = {
  id: string;
  ownerUserId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  sharedWith: string[];
};

export type ProjectBlock = {
  id: string;
  projectId: string;
  kind: BlockKind;
  position: number;
  body: string;
  updatedAt: string;
};

export type ProjectFile = {
  id: string;
  projectId: string;
  blockId: string;
  storagePath: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  createdAt: string;
  url: string | null;
};

export type TaskPatch = {
  title?: string;
  notes?: string;
  appearOn?: string | null;
  recurrenceFreq?: RecurrenceFreq | null;
  recurrenceInterval?: number;
  recurrenceWeekdays?: number[];
  projectId?: string | null;
  completedAt?: string | null;
  lastCompletedAt?: string | null;
};

type ScheduleInput = {
  appearOn: string | null;
  freq: RecurrenceFreq | null;
  interval: number;
  weekdays: number[];
};

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Your account is not connected.");
  return supabase;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function weekdayOf(day: string): number {
  return dateAtNoon(day).getUTCDay();
}

function isoDay(year: number, month0: number, day: number): string {
  return `${year}-${String(month0 + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addMonthsFrom(anchor: string, months: number): string {
  const [year, month, day] = anchor.split("-").map(Number);
  const total = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(total / 12);
  const month0 = ((total % 12) + 12) % 12;
  return isoDay(nextYear, month0, Math.min(day, daysInMonth(nextYear, month0)));
}

function addYearsFrom(anchor: string, years: number): string {
  const [year, month, day] = anchor.split("-").map(Number);
  const nextYear = year + years;
  return isoDay(nextYear, month - 1, Math.min(day, daysInMonth(nextYear, month - 1)));
}

function startOfWeek(day: string): string {
  return addDays(day, -weekdayOf(day));
}

function weeksBetween(anchorWeek: string, day: string): number {
  const start = startOfWeek(day);
  const delta = dateAtNoon(start).getTime() - dateAtNoon(anchorWeek).getTime();
  return Math.round(delta / (7 * 86_400_000));
}

function cleanWeekdays(days: number[]): number[] {
  return [...new Set(days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b);
}

export function nextAppearOn(
  appearOn: string,
  freq: RecurrenceFreq,
  interval: number,
  weekdays: number[],
  today: string,
): string {
  const step = Math.min(99, Math.max(1, Math.round(interval) || 1));
  const floor = today > appearOn ? today : appearOn;
  if (freq === "daily") {
    for (let count = 1; count < 5000; count += 1) {
      const candidate = addDays(appearOn, step * count);
      if (candidate > floor) return candidate;
    }
  }
  if (freq === "monthly") {
    for (let count = 1; count < 500; count += 1) {
      const candidate = addMonthsFrom(appearOn, step * count);
      if (candidate > floor) return candidate;
    }
  }
  if (freq === "yearly") {
    for (let count = 1; count < 200; count += 1) {
      const candidate = addYearsFrom(appearOn, step * count);
      if (candidate > floor) return candidate;
    }
  }
  const selected = cleanWeekdays(weekdays);
  const days = selected.length ? selected : [weekdayOf(appearOn)];
  const anchorWeek = startOfWeek(appearOn);
  const limit = 370 * step;
  for (let offset = 1; offset <= limit; offset += 1) {
    const candidate = addDays(floor, offset);
    if (!days.includes(weekdayOf(candidate))) continue;
    const weeks = weeksBetween(anchorWeek, candidate);
    if (weeks >= 0 && weeks % step === 0) return candidate;
  }
  return addDays(floor, step);
}

export function normalizeSchedule(input: ScheduleInput, today = chicagoToday()) {
  const interval = Math.min(99, Math.max(1, Math.round(input.interval) || 1));
  if (!input.freq) {
    return {
      appear_on: input.appearOn,
      recurrence_freq: null as RecurrenceFreq | null,
      recurrence_interval: 1,
      recurrence_weekdays: [] as number[],
    };
  }
  const appearOn = input.appearOn ?? today;
  if (input.freq === "weekly") {
    const picked = cleanWeekdays(input.weekdays);
    return {
      appear_on: appearOn,
      recurrence_freq: "weekly" as const,
      recurrence_interval: interval,
      recurrence_weekdays: picked.length ? picked : [weekdayOf(appearOn)],
    };
  }
  return {
    appear_on: appearOn,
    recurrence_freq: input.freq,
    recurrence_interval: interval,
    recurrence_weekdays: [] as number[],
  };
}

export function repeatLabel(freq: RecurrenceFreq | null, interval: number, weekdays: number[]): string | null {
  if (!freq) return null;
  if (freq === "daily") return interval <= 1 ? "Every day" : `Every ${interval} days`;
  if (freq === "weekly") {
    const days = cleanWeekdays(weekdays)
      .map((day) => WEEKDAY_LABELS[day])
      .filter(Boolean)
      .join(", ");
    const head = interval <= 1 ? "Every week" : `Every ${interval} weeks`;
    return days ? `${head} on ${days}` : head;
  }
  if (freq === "monthly") return interval <= 1 ? "Every month" : `Every ${interval} months`;
  return interval <= 1 ? "Every year" : `Every ${interval} years`;
}

export function memberName(member: Pick<MemberProfile, "displayName" | "email">): string {
  return member.displayName.trim() || member.email.trim() || "Someone";
}

export function taskBucket(task: Pick<Task, "completedAt" | "appearOn">, today: string): "now" | "later" | "done" {
  if (task.completedAt) return "done";
  if (task.appearOn && task.appearOn > today) return "later";
  return "now";
}

function recurrenceFreq(value: unknown): RecurrenceFreq | null {
  if (value === "daily" || value === "weekly" || value === "monthly" || value === "yearly") return value;
  return null;
}

function blockKind(value: unknown): BlockKind {
  if (value === "heading" || value === "note" || value === "photos" || value === "files" || value === "tasks") return value;
  return "note";
}

function asTask(row: Record<string, unknown>, sharedWith: string[]): Task {
  return {
    id: String(row.id),
    ownerUserId: String(row.owner_user_id),
    projectId: text(row.project_id),
    title: String(row.title ?? ""),
    notes: typeof row.notes === "string" ? row.notes : "",
    appearOn: text(row.appear_on),
    recurrenceFreq: recurrenceFreq(row.recurrence_freq),
    recurrenceInterval: Number(row.recurrence_interval ?? 1) || 1,
    recurrenceWeekdays: cleanWeekdays(Array.isArray(row.recurrence_weekdays) ? row.recurrence_weekdays.map(Number) : []),
    completedAt: text(row.completed_at),
    lastCompletedAt: text(row.last_completed_at),
    createdAt: String(row.created_at ?? ""),
    sharedWith,
  };
}

function asProject(row: Record<string, unknown>, sharedWith: string[]): Project {
  return {
    id: String(row.id),
    ownerUserId: String(row.owner_user_id),
    title: String(row.title ?? ""),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
    sharedWith,
  };
}

function asBlock(row: Record<string, unknown>): ProjectBlock {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    kind: blockKind(row.kind),
    position: Number(row.position ?? 0),
    body: typeof row.body === "string" ? row.body : "",
    updatedAt: String(row.updated_at ?? ""),
  };
}

function asFile(row: Record<string, unknown>, url: string | null): ProjectFile {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    blockId: String(row.block_id),
    storagePath: String(row.storage_path),
    fileName: String(row.file_name ?? "File"),
    contentType: String(row.content_type ?? ""),
    byteSize: Number(row.byte_size ?? 0),
    createdAt: String(row.created_at ?? ""),
    url,
  };
}

function fileLabel(name: string, type: string) {
  const base = name.split(/[/\\]/).pop()?.trim() || (type === "application/pdf" ? "File" : "Photo");
  return base.slice(0, 180);
}

async function sharesBy(table: "task_shares" | "project_shares", column: "task_id" | "project_id") {
  const supabase = client();
  const { data, error } = await supabase.from(table).select(`${column}, user_id`);
  if (error) throw new Error(error.message);
  const grouped = new Map<string, string[]>();
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const id = String(row[column]);
    const userId = String(row.user_id);
    grouped.set(id, [...(grouped.get(id) ?? []), userId]);
  }
  return grouped;
}

async function taskShares(id: string): Promise<string[]> {
  const supabase = client();
  const { data, error } = await supabase.from("task_shares").select("user_id").eq("task_id", id);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => String(row.user_id));
}

function taskWrite(patch: TaskPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.notes !== undefined) row.notes = patch.notes.trim() ? patch.notes.trim() : null;
  if (patch.appearOn !== undefined) row.appear_on = patch.appearOn;
  if (patch.recurrenceFreq !== undefined) row.recurrence_freq = patch.recurrenceFreq;
  if (patch.recurrenceInterval !== undefined) row.recurrence_interval = patch.recurrenceInterval;
  if (patch.recurrenceWeekdays !== undefined) row.recurrence_weekdays = patch.recurrenceWeekdays;
  if (patch.projectId !== undefined) row.project_id = patch.projectId;
  if (patch.completedAt !== undefined) row.completed_at = patch.completedAt;
  if (patch.lastCompletedAt !== undefined) row.last_completed_at = patch.lastCompletedAt;
  return row;
}

export async function syncProfile(user: User): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const meta = user.user_metadata ?? {};
  const displayName = typeof meta.display_name === "string" ? meta.display_name.trim().slice(0, 80) : "";
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    display_name: displayName,
    email: (user.email ?? "").slice(0, 320),
    updated_at: new Date().toISOString(),
  });
  if (error) return;
}

export async function listMembers(): Promise<MemberProfile[]> {
  const supabase = client();
  const { data, error } = await supabase.from("profiles").select("id, display_name, email").order("display_name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    displayName: typeof row.display_name === "string" ? row.display_name : "",
    email: typeof row.email === "string" ? row.email : "",
  }));
}

export async function listTasks(): Promise<Task[]> {
  const supabase = client();
  const [{ data, error }, shares] = await Promise.all([
    supabase.from("tasks").select(TASK_COLUMNS).order("created_at", { ascending: true }),
    sharesBy("task_shares", "task_id"),
  ]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asTask(row as Record<string, unknown>, shares.get(String(row.id)) ?? []));
}

export async function createTask(title: string, projectId: string | null = null): Promise<Task> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error("Add a title.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const inserted = await supabase
    .from("tasks")
    .insert({ owner_user_id: userData.user.id, title: trimmed, project_id: projectId })
    .select(TASK_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message ?? "Couldn't add that task.");
  return asTask(inserted.data as Record<string, unknown>, []);
}

export async function updateTask(id: string, patch: TaskPatch): Promise<Task> {
  const supabase = client();
  const updated = await supabase.from("tasks").update(taskWrite(patch)).eq("id", id).select(TASK_COLUMNS).maybeSingle();
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data) throw new Error("Couldn't save that task.");
  return asTask(updated.data as Record<string, unknown>, await taskShares(id));
}

export async function saveTaskSchedule(id: string, input: ScheduleInput): Promise<Task> {
  const schedule = normalizeSchedule(input);
  return updateTask(id, {
    appearOn: schedule.appear_on,
    recurrenceFreq: schedule.recurrence_freq,
    recurrenceInterval: schedule.recurrence_interval,
    recurrenceWeekdays: schedule.recurrence_weekdays,
  });
}

export async function setTaskDone(task: Task, done: boolean, today: string): Promise<Task> {
  if (!done) return updateTask(task.id, { completedAt: null });
  if (task.recurrenceFreq && task.appearOn) {
    return updateTask(task.id, {
      appearOn: nextAppearOn(task.appearOn, task.recurrenceFreq, task.recurrenceInterval, task.recurrenceWeekdays, today),
      completedAt: null,
      lastCompletedAt: new Date().toISOString(),
    });
  }
  return updateTask(task.id, { completedAt: new Date().toISOString() });
}

export async function deleteTask(id: string): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't delete that task.");
}

export async function setTaskShare(taskId: string, userId: string, shared: boolean): Promise<void> {
  const supabase = client();
  if (shared) {
    const { error } = await supabase.from("task_shares").insert({ task_id: taskId, user_id: userId });
    if (error && error.code !== "23505") throw new Error(error.message);
    return;
  }
  const deleted = await supabase.from("task_shares").delete().eq("task_id", taskId).eq("user_id", userId).select("task_id");
  if (deleted.error) throw new Error(deleted.error.message);
}

export async function listProjects(): Promise<Project[]> {
  const supabase = client();
  const [{ data, error }, shares] = await Promise.all([
    supabase.from("projects").select(PROJECT_COLUMNS).order("updated_at", { ascending: false }),
    sharesBy("project_shares", "project_id"),
  ]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asProject(row as Record<string, unknown>, shares.get(String(row.id)) ?? []));
}

export async function getProject(id: string): Promise<Project | null> {
  const supabase = client();
  const { data, error } = await supabase.from("projects").select(PROJECT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const shares = await supabase.from("project_shares").select("user_id").eq("project_id", id);
  if (shares.error) throw new Error(shares.error.message);
  return asProject(
    data as Record<string, unknown>,
    (shares.data ?? []).map((row) => String(row.user_id)),
  );
}

export async function createProject(title: string, shareWith: string[] = []): Promise<Project> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error("Add a title.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const inserted = await supabase
    .from("projects")
    .insert({ owner_user_id: userData.user.id, title: trimmed })
    .select(PROJECT_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) throw new Error(inserted.error?.message ?? "Couldn't create that project.");
  const project = asProject(inserted.data as Record<string, unknown>, []);
  const shared: string[] = [];
  for (const userId of shareWith) {
    if (userId === project.ownerUserId) continue;
    await setProjectShare(project.id, userId, true);
    shared.push(userId);
  }
  return { ...project, sharedWith: shared };
}

export async function updateProjectTitle(id: string, title: string): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error("Add a title.");
  const supabase = client();
  const updated = await supabase.from("projects").update({ title: trimmed }).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't save that project.");
}

export async function deleteProject(id: string): Promise<void> {
  const files = await listProjectFiles(id);
  const supabase = client();
  const deleted = await supabase.from("projects").delete().eq("id", id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't delete that project.");
  if (files.length) await supabase.storage.from(PROJECT_BUCKET).remove(files.map((file) => file.storagePath));
}

export async function setProjectShare(projectId: string, userId: string, shared: boolean): Promise<void> {
  const supabase = client();
  if (shared) {
    const { error } = await supabase.from("project_shares").insert({ project_id: projectId, user_id: userId });
    if (error && error.code !== "23505") throw new Error(error.message);
    return;
  }
  const deleted = await supabase.from("project_shares").delete().eq("project_id", projectId).eq("user_id", userId).select("project_id");
  if (deleted.error) throw new Error(deleted.error.message);
}

export async function listBlocks(projectId: string): Promise<ProjectBlock[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("project_blocks")
    .select(BLOCK_COLUMNS)
    .eq("project_id", projectId)
    .order("position", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asBlock(row as Record<string, unknown>));
}

export async function createBlock(projectId: string, kind: BlockKind): Promise<ProjectBlock> {
  const existing = await listBlocks(projectId);
  if (kind === "tasks" && existing.some((block) => block.kind === "tasks")) {
    throw new Error("This project already has a task list.");
  }
  const position = existing.reduce((max, block) => Math.max(max, block.position), -1) + 1;
  const supabase = client();
  const inserted = await supabase
    .from("project_blocks")
    .insert({ project_id: projectId, kind, position, body: "" })
    .select(BLOCK_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) {
    if (inserted.error?.code === "23505") throw new Error("This project already has a task list.");
    throw new Error(inserted.error?.message ?? "Couldn't add that block.");
  }
  return asBlock(inserted.data as Record<string, unknown>);
}

export async function updateBlock(id: string, body: string): Promise<void> {
  const supabase = client();
  const updated = await supabase.from("project_blocks").update({ body }).eq("id", id).select("id");
  if (updated.error) throw new Error(updated.error.message);
  if (!updated.data?.length) throw new Error("Couldn't save that block.");
}

export async function moveBlock(blocks: ProjectBlock[], id: string, direction: -1 | 1): Promise<ProjectBlock[]> {
  const ordered = [...blocks].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const index = ordered.findIndex((block) => block.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ordered.length) return ordered;
  const next = ordered.slice();
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  const supabase = client();
  const saved = next.map((block, position) => ({ ...block, position }));
  const results = await Promise.all(
    saved.map((block) => supabase.from("project_blocks").update({ position: block.position }).eq("id", block.id)),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);
  return saved;
}

export async function deleteBlock(block: ProjectBlock): Promise<void> {
  const files =
    block.kind === "photos" || block.kind === "files"
      ? (await listProjectFiles(block.projectId)).filter((file) => file.blockId === block.id)
      : [];
  const supabase = client();
  const deleted = await supabase.from("project_blocks").delete().eq("id", block.id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that block.");
  if (files.length) await supabase.storage.from(PROJECT_BUCKET).remove(files.map((file) => file.storagePath));
}

async function signedFiles(rows: Record<string, unknown>[]): Promise<ProjectFile[]> {
  if (!rows.length) return [];
  const supabase = client();
  const signed = await supabase.storage.from(PROJECT_BUCKET).createSignedUrls(
    rows.map((row) => String(row.storage_path)),
    60 * 60,
  );
  const byPath = new Map((signed.data ?? []).filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl as string]));
  return rows.map((row) => asFile(row, byPath.get(String(row.storage_path)) ?? null));
}

export async function listProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const supabase = client();
  const { data, error } = await supabase
    .from("project_files")
    .select(FILE_COLUMNS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return signedFiles((data ?? []) as Record<string, unknown>[]);
}

export async function addProjectFile(projectId: string, blockId: string, file: File): Promise<ProjectFile> {
  const type = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!FILE_TYPES.has(type)) throw new Error("Use a photo or a PDF.");
  if (file.size <= 0 || file.size > 10_485_760) throw new Error("That file needs to be under 10 MB.");
  const supabase = client();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in required.");
  const id = crypto.randomUUID();
  const path = `${projectId}/${id}`;
  const uploaded = await supabase.storage.from(PROJECT_BUCKET).upload(path, file, { contentType: type });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const inserted = await supabase
    .from("project_files")
    .insert({
      id,
      project_id: projectId,
      block_id: blockId,
      storage_path: path,
      file_name: fileLabel(file.name, type),
      content_type: type,
      byte_size: file.size,
      created_by: userData.user.id,
    })
    .select(FILE_COLUMNS)
    .single();
  if (inserted.error || !inserted.data) {
    await supabase.storage.from(PROJECT_BUCKET).remove([path]);
    throw new Error(inserted.error?.message ?? "Couldn't save that file.");
  }
  const signed = await supabase.storage.from(PROJECT_BUCKET).createSignedUrl(path, 60 * 60);
  return asFile(inserted.data as Record<string, unknown>, signed.data?.signedUrl ?? null);
}

export async function removeProjectFile(file: ProjectFile): Promise<void> {
  const supabase = client();
  const deleted = await supabase.from("project_files").delete().eq("id", file.id).select("id");
  if (deleted.error) throw new Error(deleted.error.message);
  if (!deleted.data?.length) throw new Error("Couldn't remove that file.");
  await supabase.storage.from(PROJECT_BUCKET).remove([file.storagePath]);
}
