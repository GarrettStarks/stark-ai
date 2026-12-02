import type { Exercise, LastHint, SmartDefault, WorkoutSet } from "@/lib/types";
import { formatDay } from "@/lib/dates";

export function repRange(targetReps: string): { min: number; max: number } {
  const nums = [...targetReps.matchAll(/\d+/g)].map((match) => Number(match[0]));
  if (nums.length === 0) return { min: 8, max: 12 };
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

export function formatLoad(weight: number): string {
  return Number.isInteger(weight) ? String(weight) : String(Number(weight.toFixed(2)));
}

export function formatWeight(weight: number | null | undefined): string {
  if (weight == null || Number.isNaN(Number(weight))) return "BW";
  return `${formatLoad(Number(weight))} lb`;
}

function finite(value: number | null | undefined): number | null {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function topped(sets: WorkoutSet[], maxReps: number): boolean {
  if (sets.length === 0) return false;
  const weights = sets.map((set) => finite(set.weight_lb));
  const first = weights[0];
  const same = weights.every(
    (weight) =>
      (weight === null && first === null) ||
      (weight !== null && first !== null && Math.abs(weight - first) < 0.001),
  );
  return same && sets.every((set) => (set.reps ?? 0) >= maxReps);
}

function nextLoad(current: number, name: string, history: number[]): number {
  const unique = [...new Set(history.filter((weight) => Number.isFinite(weight)))].sort((a, b) => a - b);
  const higher = unique.find((weight) => weight > current + 0.001);
  if (higher !== undefined) return higher;
  if (/\bDB\b/i.test(name) || /dumbbell/i.test(name)) return Math.min(current + 5, 35);
  const gaps: number[] = [];
  for (let index = 1; index < unique.length; index += 1) {
    const gap = unique[index] - unique[index - 1];
    if (gap > 0) gaps.push(gap);
  }
  if (gaps.length > 0) {
    gaps.sort((a, b) => a - b);
    return current + gaps[Math.floor(gaps.length / 2)];
  }
  return current + 5;
}

function fromHistory(exercise: Exercise, sets: WorkoutSet[], weightHistory: number[]): SmartDefault | null {
  if (sets.length === 0) return null;
  const range = repRange(exercise.targetReps);
  const ordered = [...sets].sort((a, b) => a.set_number - b.set_number);
  const last = ordered[ordered.length - 1];
  const reps = last.reps ?? range.min;
  const weight = finite(last.weight_lb);
  const bodyweight = Boolean(exercise.bodyweight) || weight === null;
  if (topped(ordered, range.max)) {
    if (bodyweight) {
      return {
        kind: "progression",
        weightLb: null,
        reps: range.max,
        label: `Progression · keep ${range.max} reps (BW)`,
      };
    }
    const stepped = nextLoad(weight ?? 0, exercise.name, weightHistory);
    return {
      kind: "progression",
      weightLb: stepped,
      reps: range.min,
      label:
        stepped > (weight ?? 0)
          ? `Progression · ${formatLoad(stepped)} lb × ${range.min} (topped ${range.max})`
          : `Progression · ${formatLoad(stepped)} lb × ${range.min}`,
    };
  }
  const nextReps = Math.min(reps + 1, range.max);
  if (bodyweight) {
    return {
      kind: "progression",
      weightLb: null,
      reps: nextReps,
      label: `Progression · ${nextReps} reps (BW)`,
    };
  }
  return {
    kind: "progression",
    weightLb: weight,
    reps: nextReps,
    label: `Progression · ${formatLoad(weight ?? 0)} lb × ${nextReps}`,
  };
}

export function smartDefault(exercise: Exercise, sessionSets: WorkoutSet[], hint: LastHint | null): SmartDefault {
  const ordered = [...sessionSets].sort((a, b) => a.set_number - b.set_number);
  if (ordered.length > 0) {
    const last = ordered[ordered.length - 1];
    const weight = finite(last.weight_lb);
    return {
      kind: "session",
      weightLb: exercise.bodyweight && weight === null ? null : weight,
      reps: last.reps ?? repRange(exercise.targetReps).min,
      label: "Defaults from last set this session",
    };
  }
  if (hint && hint.sets.length > 0) {
    const progressed = fromHistory(exercise, hint.sets, hint.weightHistory);
    if (progressed) return progressed;
    const last = hint.sets[hint.sets.length - 1];
    const weight = finite(last.weight_lb);
    const when = hint.sessionDate ? formatDay(hint.sessionDate) : "prior";
    return {
      kind: "history",
      weightLb: exercise.bodyweight || weight === null ? null : weight,
      reps: last.reps ?? repRange(exercise.targetReps).min,
      label: `Defaults from last session (${when})`,
    };
  }
  return {
    kind: "template",
    weightLb: exercise.bodyweight ? null : exercise.defaultWeightLb,
    reps: repRange(exercise.targetReps).min,
    label: "Defaults from program target",
  };
}

export function sessionSummary(sessionType: string, sessionDate: string, sets: WorkoutSet[]): string {
  const groups = new Map<string, WorkoutSet[]>();
  for (const set of [...sets].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const list = groups.get(set.exercise_name) ?? [];
    list.push(set);
    groups.set(set.exercise_name, list);
  }
  const lines = [`Workout ${sessionType} — ${sessionDate}`, ""];
  if (groups.size === 0) {
    lines.push("(no sets logged)");
    return lines.join("\n");
  }
  for (const [name, list] of groups) {
    const ordered = [...list].sort((a, b) => a.set_number - b.set_number);
    const bits = ordered.map((set) => `${set.reps ?? "—"}×${formatWeight(set.weight_lb)}`);
    lines.push(`${name}: ${ordered.length} set${ordered.length === 1 ? "" : "s"} — ${bits.join(", ")}`);
  }
  return lines.join("\n");
}
