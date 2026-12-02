import { chicagoDay, chicagoToday } from "@/lib/dates";
import { fixtures } from "@/lib/fixtures";
import { matchNames } from "@/lib/program";
import { formatWeight } from "@/lib/progression";
import { getSupabase } from "@/lib/supabase";
import {
  LinkDownError,
  type BodyMetric,
  type FoodLog,
  type LastHint,
  type NutritionTargets,
  type SetDraft,
  type SupplementDose,
  type SupplementProtocol,
  type WorkoutSession,
  type WorkoutSet,
} from "@/lib/types";

const FALLBACK_TARGETS: NutritionTargets = {
  calories: 2250,
  protein_g: 180,
  carbs_g: null,
  fat_g: null,
};

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asSession(row: Record<string, unknown>): WorkoutSession {
  return {
    id: String(row.id),
    session_date: String(row.session_date),
    session_type: String(row.session_type),
    status: String(row.status),
    notes: text(row.notes),
    created_at: String(row.created_at ?? ""),
    updated_at: text(row.updated_at),
  };
}

function asSet(row: Record<string, unknown>): WorkoutSet {
  return {
    id: String(row.id),
    session_id: String(row.session_id),
    exercise_name: String(row.exercise_name),
    set_number: Number(row.set_number),
    reps: num(row.reps),
    weight_lb: num(row.weight_lb),
    tempo: text(row.tempo),
    notes: text(row.notes),
    created_at: String(row.created_at ?? ""),
  };
}

function asFood(row: Record<string, unknown>): FoodLog {
  return {
    id: String(row.id),
    logged_at: String(row.logged_at),
    meal: text(row.meal),
    description: text(row.description),
    protein_g: num(row.protein_g),
    calories: num(row.calories),
    carbs_g: num(row.carbs_g),
    fat_g: num(row.fat_g),
    notes: text(row.notes),
  };
}

function asMetric(row: Record<string, unknown>): BodyMetric {
  return {
    id: String(row.id),
    measured_at: String(row.measured_at),
    weight_lb: num(row.weight_lb),
    waist_in: num(row.waist_in),
    notes: text(row.notes),
  };
}

function asProtocol(row: Record<string, unknown>): SupplementProtocol {
  return {
    id: String(row.id),
    compound: String(row.compound),
    dose_amount: num(row.dose_amount),
    dose_unit: text(row.dose_unit),
    frequency: text(row.frequency),
    active: row.active !== false,
    notes: text(row.notes),
    start_date: text(row.start_date),
    end_date: text(row.end_date),
  };
}

function asDose(row: Record<string, unknown>): SupplementDose {
  return {
    id: String(row.id),
    protocol_id: text(row.protocol_id),
    compound: String(row.compound),
    taken_at: String(row.taken_at),
    dose_amount: num(row.dose_amount),
    dose_unit: text(row.dose_unit),
    notes: text(row.notes),
  };
}

function rows(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

export type FuelSnapshot = {
  linked: boolean;
  foods: FoodLog[];
  targets: NutritionTargets;
  protocols: SupplementProtocol[];
  doses: SupplementDose[];
};

export type PerformanceSnapshot = {
  linked: boolean;
  sessions: WorkoutSession[];
  metrics: BodyMetric[];
};

export type HubSnapshot = FuelSnapshot & PerformanceSnapshot & { open: WorkoutSession | null };

async function throwIf(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadFuel(): Promise<FuelSnapshot> {
  const supabase = getSupabase();
  if (!supabase) {
    const data = fixtures();
    return {
      linked: false,
      foods: data.foods,
      targets: data.targets,
      protocols: data.protocols,
      doses: data.doses,
    };
  }
  const [foods, targets, protocols, doses] = await Promise.all([
    supabase
      .from("food_logs")
      .select("id, logged_at, meal, description, protein_g, calories, carbs_g, fat_g, notes")
      .order("logged_at", { ascending: true }),
    supabase
      .from("nutrition_targets")
      .select("calories, protein_g, carbs_g, fat_g, effective_from, created_at")
      .order("effective_from", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("supplement_protocols")
      .select("id, compound, dose_amount, dose_unit, frequency, active, notes, start_date, end_date")
      .eq("active", true)
      .order("compound"),
    supabase
      .from("supplement_doses")
      .select("id, protocol_id, compound, taken_at, dose_amount, dose_unit, notes")
      .order("taken_at", { ascending: true }),
  ]);
  await throwIf(foods.error);
  await throwIf(targets.error);
  await throwIf(protocols.error);
  await throwIf(doses.error);
  const targetRows = rows(targets.data);
  const preferred = targetRows.find((row) => Number(row.calories) === 2250) ?? targetRows[0];
  return {
    linked: true,
    foods: rows(foods.data).map(asFood),
    targets: preferred
      ? {
          calories: num(preferred.calories) || FALLBACK_TARGETS.calories,
          protein_g: num(preferred.protein_g) || FALLBACK_TARGETS.protein_g,
          carbs_g: preferred.carbs_g == null ? null : num(preferred.carbs_g),
          fat_g: preferred.fat_g == null ? null : num(preferred.fat_g),
        }
      : FALLBACK_TARGETS,
    protocols: rows(protocols.data).map(asProtocol),
    doses: rows(doses.data).map(asDose),
  };
}

export async function loadPerformance(): Promise<PerformanceSnapshot> {
  const supabase = getSupabase();
  if (!supabase) {
    const data = fixtures();
    return { linked: false, sessions: data.sessions, metrics: data.metrics };
  }
  const [sessions, metrics] = await Promise.all([
    supabase
      .from("workout_sessions")
      .select("id, session_date, session_type, status, notes, created_at, updated_at")
      .order("session_date", { ascending: true }),
    supabase
      .from("body_metrics")
      .select("id, measured_at, weight_lb, waist_in, notes")
      .order("measured_at", { ascending: true }),
  ]);
  await throwIf(sessions.error);
  await throwIf(metrics.error);
  return {
    linked: true,
    sessions: rows(sessions.data).map(asSession),
    metrics: rows(metrics.data).map(asMetric),
  };
}

export async function loadOpenSession(): Promise<WorkoutSession | null> {
  const today = chicagoToday();
  const supabase = getSupabase();
  if (!supabase) {
    const open = fixtures().sessions.filter((session) => session.status === "in_progress");
    return (
      open.find((session) => session.session_date === today) ??
      [...open].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ??
      null
    );
  }
  const todayQuery = await supabase
    .from("workout_sessions")
    .select("*")
    .eq("status", "in_progress")
    .eq("session_date", today)
    .order("created_at", { ascending: false })
    .limit(1);
  await throwIf(todayQuery.error);
  const todayRows = rows(todayQuery.data);
  if (todayRows[0]) return asSession(todayRows[0]);
  const anyQuery = await supabase
    .from("workout_sessions")
    .select("*")
    .eq("status", "in_progress")
    .order("created_at", { ascending: false })
    .limit(1);
  await throwIf(anyQuery.error);
  const anyRows = rows(anyQuery.data);
  return anyRows[0] ? asSession(anyRows[0]) : null;
}

export async function loadHub(): Promise<HubSnapshot> {
  const [fuel, performance, open] = await Promise.all([loadFuel(), loadPerformance(), loadOpenSession()]);
  return { ...fuel, ...performance, open, linked: fuel.linked && performance.linked };
}

export async function loadSession(id: string): Promise<{ session: WorkoutSession | null; sets: WorkoutSet[] }> {
  const supabase = getSupabase();
  if (!supabase) {
    const data = fixtures();
    return {
      session: data.sessions.find((session) => session.id === id) ?? null,
      sets: data.sets.filter((set) => set.session_id === id),
    };
  }
  const [session, sets] = await Promise.all([
    supabase.from("workout_sessions").select("*").eq("id", id).maybeSingle(),
    supabase.from("workout_sets").select("*").eq("session_id", id).order("created_at", { ascending: true }),
  ]);
  await throwIf(session.error);
  await throwIf(sets.error);
  return {
    session: session.data ? asSession(session.data as Record<string, unknown>) : null,
    sets: rows(sets.data).map(asSet),
  };
}

export async function loadExerciseNames(): Promise<string[]> {
  const supabase = getSupabase();
  if (!supabase) {
    return [...new Set(fixtures().sets.map((set) => set.exercise_name))].sort((a, b) => a.localeCompare(b));
  }
  const query = await supabase.from("workout_sets").select("exercise_name").order("exercise_name", { ascending: true }).limit(1000);
  await throwIf(query.error);
  return [...new Set(rows(query.data).map((row) => String(row.exercise_name ?? "")).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export async function loadLastHint(name: string, sessionId: string): Promise<LastHint | null> {
  const names = matchNames(name);
  const supabase = getSupabase();
  const source = supabase
    ? await (async () => {
        const setsQuery = await supabase
          .from("workout_sets")
          .select("id, session_id, exercise_name, set_number, reps, weight_lb, tempo, notes, created_at")
          .in("exercise_name", names)
          .neq("session_id", sessionId)
          .order("created_at", { ascending: false })
          .limit(120);
        await throwIf(setsQuery.error);
        const sets = rows(setsQuery.data).map(asSet);
        if (sets.length === 0) return null;
        const latestSession = sets[0].session_id;
        const dateQuery = await supabase.from("workout_sessions").select("id, session_date").eq("id", latestSession).maybeSingle();
        const sessionDate =
          (dateQuery.data as { session_date?: string } | null)?.session_date ?? sets[0].created_at.slice(0, 10);
        return { sets, sessionDate, sessions: [] as WorkoutSession[] };
      })()
    : {
        sets: fixtures().sets.filter(
          (set) => set.session_id !== sessionId && names.some((alias) => alias.toLowerCase() === set.exercise_name.toLowerCase()),
        ),
        sessionDate: "",
        sessions: fixtures().sessions,
      };
  if (!source || source.sets.length === 0) return null;
  const ordered = [...source.sets].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latestSession = ordered[0].session_id;
  const inSession = source.sets.filter((set) => set.session_id === latestSession);
  const matchedName =
    inSession.find((set) => set.exercise_name.toLowerCase() === name.toLowerCase())?.exercise_name ??
    inSession[0]?.exercise_name ??
    name;
  const matched = inSession
    .filter((set) => set.exercise_name === matchedName)
    .sort((a, b) => a.set_number - b.set_number);
  const weightHistory = [
    ...new Set(
      source.sets
        .map((set) => set.weight_lb)
        .filter((weight): weight is number => weight != null && Number.isFinite(weight)),
    ),
  ].sort((a, b) => a - b);
  const sessionDate =
    source.sessionDate ||
    source.sessions.find((session) => session.id === latestSession)?.session_date ||
    matched[0]?.created_at.slice(0, 10) ||
    "";
  const bits = matched.map((set) => `${set.reps ?? "—"}×${formatWeight(set.weight_lb)}`);
  const alias = matchedName !== name ? ` as “${matchedName}”` : "";
  const count = matched.length;
  return {
    sessionId: latestSession,
    sessionDate,
    sets: matched,
    summary: `${count} set${count === 1 ? "" : "s"} — ${bits.join(", ")}${alias}`,
    weightHistory,
    matchedName,
  };
}

export async function startSession(sessionType: string): Promise<WorkoutSession> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase
    .from("workout_sessions")
    .insert({
      session_date: chicagoToday(),
      session_type: sessionType,
      status: "in_progress",
      notes: null,
    })
    .select("*")
    .single();
  await throwIf(query.error);
  return asSession(query.data as Record<string, unknown>);
}

export async function logSet(sessionId: string, draft: SetDraft): Promise<WorkoutSet> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase.from("workout_sets").insert({ session_id: sessionId, ...draft }).select("*").single();
  await throwIf(query.error);
  await supabase.from("workout_sessions").update({ updated_at: new Date().toISOString() }).eq("id", sessionId);
  return asSet(query.data as Record<string, unknown>);
}

export async function undoSet(setId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase.from("workout_sets").delete().eq("id", setId);
  await throwIf(query.error);
}

export async function renameSessionSets(sessionId: string, from: string, to: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase
    .from("workout_sets")
    .update({ exercise_name: to })
    .eq("session_id", sessionId)
    .eq("exercise_name", from);
  await throwIf(query.error);
}

export async function completeSession(sessionId: string): Promise<WorkoutSession> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase
    .from("workout_sessions")
    .update({ status: "completed", updated_at: new Date().toISOString() })
    .eq("id", sessionId)
    .select("*")
    .single();
  await throwIf(query.error);
  return asSession(query.data as Record<string, unknown>);
}

export async function logDose(protocol: SupplementProtocol): Promise<SupplementDose> {
  const supabase = getSupabase();
  if (!supabase) throw new LinkDownError();
  const query = await supabase
    .from("supplement_doses")
    .insert({
      protocol_id: protocol.id,
      compound: protocol.compound,
      taken_at: new Date().toISOString(),
      dose_amount: protocol.dose_amount,
      dose_unit: protocol.dose_unit,
      notes: "Logged from dashboard",
    })
    .select("id, protocol_id, compound, taken_at, dose_amount, dose_unit, notes")
    .single();
  await throwIf(query.error);
  return asDose(query.data as Record<string, unknown>);
}

export function foodsOnDay(foods: FoodLog[], day: string): FoodLog[] {
  return foods
    .filter((food) => chicagoDay(food.logged_at) === day)
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at));
}
