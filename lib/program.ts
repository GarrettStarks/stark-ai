import type { DayKey, Exercise } from "@/lib/types";

export const DAYS = [
  { key: "A", label: "Day A", subtitle: "Push", sessionType: "A" },
  { key: "B", label: "Day B", subtitle: "Pull", sessionType: "B" },
  { key: "C", label: "Day C", subtitle: "Legs + upper", sessionType: "C" },
  { key: "catch-up", label: "Catch-up", subtitle: "Full-body", sessionType: "catch-up" },
] as const;

export const WARMUPS: Partial<Record<DayKey, string>> = {
  C: "Warm-up: slant board calf stretch 2×45 s (straight + bent knee), bodyweight squat hold 2×20 s",
};

const ALIASES: Record<string, string[]> = {
  "Slant board DB front squat": ["DB front squat (two DBs)", "DB front squat"],
  "Bulgarian split squat (front foot on slant)": ["Bulgarian split squat"],
};

const EXTRA: Exercise[] = [
  {
    name: "DB front squat (two DBs)",
    targetSets: 3,
    targetReps: "10–12",
    defaultWeightLb: 70,
    weightHint: "70 (flat)",
  },
  {
    name: "Bulgarian split squat",
    targetSets: 3,
    targetReps: "8–10/side",
    defaultWeightLb: 30,
    weightHint: "30 (flat)",
  },
  {
    name: "DB calf raise",
    targetSets: 3,
    targetReps: "12–15",
    defaultWeightLb: 35,
    weightHint: "35 (flat)",
  },
];

export const PROGRAM: Record<DayKey, Exercise[]> = {
  A: [
    {
      name: "Cable chest press",
      targetSets: 3,
      targetReps: "8–10",
      defaultWeightLb: 154,
      weightHint: "160–165 (default 154×10)",
    },
    {
      name: "Cable overhead press",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 33,
      weightHint: "33",
    },
    {
      name: "Cable fly",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 70,
      weightHint: "70–75",
    },
    {
      name: "DB lateral raise",
      targetSets: 3,
      targetReps: "12–15",
      defaultWeightLb: 15,
      weightHint: "15–20",
    },
    {
      name: "Cable pushdown",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 44,
      weightHint: "44",
    },
    {
      name: "Push-ups feet elevated",
      targetSets: 2,
      targetReps: "15–20",
      defaultWeightLb: null,
      weightHint: "BW",
      bodyweight: true,
    },
  ],
  B: [
    {
      name: "Pull-ups",
      targetSets: 3,
      targetReps: "8",
      defaultWeightLb: null,
      weightHint: "BW",
      notes: "3-sec lowers",
      bodyweight: true,
    },
    {
      name: "Cable row",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 185,
      weightHint: "~185",
    },
    {
      name: "Face pull",
      targetSets: 3,
      targetReps: "12–15",
      defaultWeightLb: 110,
      weightHint: "~110",
    },
    {
      name: "Cable reverse fly",
      targetSets: 3,
      targetReps: "12–15",
      defaultWeightLb: 11,
      weightHint: "11",
    },
    {
      name: "DB curl strict",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 35,
      weightHint: "35",
    },
    {
      name: "Hanging knee raise",
      targetSets: 2,
      targetReps: "15",
      defaultWeightLb: null,
      weightHint: "BW",
      bodyweight: true,
    },
  ],
  C: [
    {
      name: "Slant board DB front squat",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 70,
      weightHint: "70 (two 35s)",
      notes: "Board at 25–35°, heels elevated, knees travel over toes, chest tall",
    },
    {
      name: "RDL",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 70,
      weightHint: "70",
    },
    {
      name: "Bulgarian split squat (front foot on slant)",
      targetSets: 3,
      targetReps: "8–10/side",
      defaultWeightLb: 30,
      weightHint: "30",
      notes: "Front foot on board, torso upright",
    },
    {
      name: "Slant board single-leg calf raise",
      targetSets: 3,
      targetReps: "12–15/side",
      defaultWeightLb: 35,
      weightHint: "35 (one DB)",
      notes: "2 s up, 3 s down, full stretch at bottom",
    },
    {
      name: "Cable wood chopper",
      targetSets: 3,
      targetReps: "10",
      defaultWeightLb: 44,
      weightHint: "~44",
    },
    {
      name: "Single-arm decline press",
      targetSets: 3,
      targetReps: "12",
      defaultWeightLb: 66,
      weightHint: "~66",
    },
  ],
  "catch-up": [
    {
      name: "DB front squat (two DBs)",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 70,
      weightHint: "70",
    },
    {
      name: "Cable chest press",
      targetSets: 3,
      targetReps: "8–10",
      defaultWeightLb: 154,
      weightHint: "154+",
    },
    {
      name: "Pull-ups",
      targetSets: 3,
      targetReps: "8",
      defaultWeightLb: null,
      weightHint: "BW",
      notes: "3-sec lowers",
      bodyweight: true,
    },
    {
      name: "RDL",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 70,
      weightHint: "70",
    },
    {
      name: "Cable row",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 185,
      weightHint: "185",
    },
    {
      name: "DB curl strict",
      targetSets: 3,
      targetReps: "10–12",
      defaultWeightLb: 35,
      weightHint: "30–35",
    },
  ],
};

const GROUPS: Record<string, string> = {
  "Cable chest press": "Push",
  "Cable overhead press": "Push",
  "Cable fly": "Push",
  "DB lateral raise": "Push",
  "Cable pushdown": "Push",
  "Push-ups feet elevated": "Push",
  "Single-arm decline press": "Push",
  "Pull-ups": "Pull",
  "Cable row": "Pull",
  "Face pull": "Pull",
  "Cable reverse fly": "Pull",
  "DB curl strict": "Pull",
  "DB curl (strict)": "Pull",
  "Hanging knee raise": "Core / other",
  "DB front squat (two DBs)": "Legs",
  "Slant board DB front squat": "Legs",
  RDL: "Legs",
  "Bulgarian split squat": "Legs",
  "Bulgarian split squat (front foot on slant)": "Legs",
  "DB calf raise": "Legs",
  "Slant board single-leg calf raise": "Legs",
  "Cable wood chopper": "Core / other",
};

const GROUP_ORDER = ["Push", "Pull", "Legs", "Core / other"];

export function sessionTitle(sessionType: string): string {
  const day = DAYS.find((item) => item.sessionType === sessionType);
  if (day) return `${day.label} · ${day.subtitle}`;
  if (sessionType === "full-body") return "Catch-up · Full-body";
  return sessionType;
}

export function normalizeSessionType(sessionType: string): DayKey | null {
  if (sessionType === "A" || sessionType === "B" || sessionType === "C") return sessionType;
  if (sessionType === "catch-up" || sessionType === "full-body") return "catch-up";
  return null;
}

export function matchNames(name: string): string[] {
  return [name, ...(ALIASES[name] ?? [])];
}

export function tempoFor(notes?: string | null): string | null {
  const text = notes ?? "";
  if (text.includes("3-sec")) return "3-sec lower";
  if (/2 s up.*3 s down/i.test(text)) return "2s up / 3s down";
  return null;
}

function catalog(): Exercise[] {
  const map = new Map<string, Exercise>();
  for (const day of ["A", "B", "C"] as const) {
    for (const exercise of PROGRAM[day]) {
      if (!map.has(exercise.name)) map.set(exercise.name, exercise);
    }
  }
  return [...map.values(), ...EXTRA];
}

export function exerciseFromName(name: string, base?: Exercise): Exercise {
  const found = catalog().find((exercise) => exercise.name.toLowerCase() === name.toLowerCase());
  if (found) return { ...found, name };
  return {
    name,
    targetSets: base?.targetSets ?? 3,
    targetReps: base?.targetReps ?? "8–12",
    defaultWeightLb: base?.defaultWeightLb ?? null,
    weightHint: base?.weightHint ?? "—",
    notes: base?.notes,
    bodyweight: base?.bodyweight,
  };
}

export function swapGroups(historyNames: string[]) {
  const known = catalog();
  const knownNames = new Set(known.map((exercise) => exercise.name));
  const buckets = new Map<string, string[]>();
  for (const exercise of known) {
    const label = GROUPS[exercise.name] ?? "Core / other";
    const names = buckets.get(label) ?? [];
    if (!names.includes(exercise.name)) names.push(exercise.name);
    buckets.set(label, names);
  }
  const groups = GROUP_ORDER.map((label) => ({
    label,
    names: (buckets.get(label) ?? []).sort((a, b) => a.localeCompare(b)),
  })).filter((group) => group.names.length > 0);
  const history = historyNames
    .filter((name) => name && !knownNames.has(name))
    .sort((a, b) => a.localeCompare(b));
  if (history.length > 0) groups.push({ label: "From history", names: history });
  return groups;
}

export function resolveExercises(
  sessionType: string,
  sets: { exercise_name: string; created_at: string }[],
  swaps: Record<number, string>,
): Exercise[] {
  const key = normalizeSessionType(sessionType);
  const template = key ? PROGRAM[key] : [];
  const list = template.map((exercise, index) =>
    swaps[index] ? exerciseFromName(swaps[index], exercise) : { ...exercise },
  );
  const taken = new Set(list.map((exercise) => exercise.name));
  const seen = new Set<string>();
  const loggedOrder: string[] = [];
  for (const set of [...sets].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (seen.has(set.exercise_name)) continue;
    seen.add(set.exercise_name);
    loggedOrder.push(set.exercise_name);
  }
  const extras = loggedOrder.filter((name) => !taken.has(name));
  if (extras.length === 0) return list;
  const emptySlots = list
    .map((exercise, index) => ({ index, empty: !sets.some((set) => set.exercise_name === exercise.name) }))
    .filter((slot) => slot.empty)
    .map((slot) => slot.index);
  let cursor = 0;
  for (const index of emptySlots) {
    if (cursor >= extras.length) break;
    list[index] = exerciseFromName(extras[cursor], list[index]);
    cursor += 1;
  }
  while (cursor < extras.length) {
    list.push(exerciseFromName(extras[cursor]));
    cursor += 1;
  }
  return list;
}

export const SWAP_STORAGE_PREFIX = "wl-swaps:";
