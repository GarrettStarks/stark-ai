import { addDays, chicagoToday, isoAtChicagoNoon } from "@/lib/dates";
import { PROGRAM } from "@/lib/program";
import type {
  BodyMetric,
  FoodLog,
  NutritionTargets,
  SupplementDose,
  SupplementProtocol,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";

export type FixtureDb = {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  foods: FoodLog[];
  metrics: BodyMetric[];
  protocols: SupplementProtocol[];
  doses: SupplementDose[];
  targets: NutritionTargets;
};

function stamp(day: string, hour = 18): string {
  return isoAtChicagoNoon(day).replace("T18:", `T${String(hour).padStart(2, "0")}:`);
}

export function buildFixtures(today = chicagoToday()): FixtureDb {
  const live: WorkoutSession = {
    id: "fixture-live",
    session_date: today,
    session_type: "A",
    status: "in_progress",
    notes: null,
    created_at: stamp(today, 15),
    updated_at: stamp(today, 16),
  };
  const doneDay = addDays(today, -2);
  const done: WorkoutSession = {
    id: "fixture-done",
    session_date: doneDay,
    session_type: "A",
    status: "completed",
    notes: null,
    created_at: stamp(doneDay, 15),
    updated_at: stamp(doneDay, 17),
  };
  const empty: WorkoutSession = {
    id: "fixture-empty",
    session_date: addDays(today, -12),
    session_type: "B",
    status: "in_progress",
    notes: null,
    created_at: stamp(addDays(today, -12), 14),
    updated_at: null,
  };

  const completed: WorkoutSession[] = [];
  const rotation = ["A", "B", "C"] as const;
  let cursor = 0;
  for (let ago = 21; ago >= 1; ago -= 1) {
    if (ago % 3 === 0) continue;
    const day = addDays(today, -ago);
    if (day === doneDay) continue;
    completed.push({
      id: `fixture-day-${day}`,
      session_date: day,
      session_type: rotation[cursor % 3],
      status: "completed",
      notes: null,
      created_at: stamp(day, 16),
      updated_at: stamp(day, 17),
    });
    cursor += 1;
  }

  const doneSets: WorkoutSet[] = PROGRAM.A.flatMap((exercise, exerciseIndex) => {
    const reps = exercise.bodyweight ? 8 : 12;
    return [1, 2, 3].slice(0, exercise.targetSets).map((setNumber) => ({
      id: `fixture-set-${exerciseIndex}-${setNumber}`,
      session_id: done.id,
      exercise_name: exercise.name,
      set_number: setNumber,
      reps: exercise.targetSets === 2 && setNumber === 3 ? null : reps,
      weight_lb: exercise.bodyweight ? null : exercise.defaultWeightLb,
      tempo: exercise.notes?.includes("3-sec") ? "3-sec lower" : null,
      notes: exercise.bodyweight ? "BW" : null,
      created_at: stamp(doneDay, 15 + exerciseIndex).replace(":00:00.000Z", `:${String(setNumber).padStart(2, "0")}:00.000Z`),
    }));
  }).filter((set) => set.reps !== null);

  const liveSet: WorkoutSet = {
    id: "fixture-live-set-1",
    session_id: live.id,
    exercise_name: "Cable chest press",
    set_number: 1,
    reps: 10,
    weight_lb: 154,
    tempo: null,
    notes: null,
    created_at: stamp(today, 16),
  };

  const foods: FoodLog[] = [
    {
      id: "fixture-food-1",
      logged_at: stamp(today, 14),
      meal: "Breakfast",
      description: "Eggs, oats, berries",
      protein_g: 42,
      calories: 680,
      carbs_g: 74,
      fat_g: 22,
      notes: null,
    },
    {
      id: "fixture-food-2",
      logged_at: stamp(today, 18),
      meal: "Lunch",
      description: "Chicken, rice, greens",
      protein_g: 48,
      calories: 720,
      carbs_g: 68,
      fat_g: 18,
      notes: null,
    },
    {
      id: "fixture-food-3",
      logged_at: stamp(addDays(today, -1), 18),
      meal: "Dinner",
      description: "Salmon, potatoes",
      protein_g: 46,
      calories: 810,
      carbs_g: 54,
      fat_g: 32,
      notes: null,
    },
  ];

  const metrics: BodyMetric[] = Array.from({ length: 8 }, (_, index) => {
    const ago = (7 - index) * 2;
    const day = addDays(today, -ago);
    return {
      id: `fixture-metric-${index}`,
      measured_at: stamp(day, 13),
      weight_lb: Number((214.2 - index * 0.35).toFixed(1)),
      waist_in: index > 5 ? Number((34.5 - (index - 5) * 0.1).toFixed(1)) : null,
      notes: null,
    };
  });

  const protocols: SupplementProtocol[] = [
    {
      id: "fixture-trt",
      compound: "Testosterone",
      dose_amount: 0.4,
      dose_unit: "ml",
      frequency: "Wed and Sat",
      active: true,
      notes: null,
      start_date: addDays(today, -90),
      end_date: null,
    },
    {
      id: "fixture-cre",
      compound: "Creatine",
      dose_amount: 5,
      dose_unit: "g",
      frequency: "daily",
      active: true,
      notes: null,
      start_date: addDays(today, -120),
      end_date: null,
    },
    {
      id: "fixture-vitd",
      compound: "Vitamin D",
      dose_amount: 5000,
      dose_unit: "IU",
      frequency: "daily",
      active: true,
      notes: null,
      start_date: addDays(today, -60),
      end_date: null,
    },
  ];

  const doses: SupplementDose[] = [
    {
      id: "fixture-dose-vitd",
      protocol_id: "fixture-vitd",
      compound: "Vitamin D",
      taken_at: stamp(today, 13),
      dose_amount: 5000,
      dose_unit: "IU",
      notes: "Logged from dashboard",
    },
  ];

  return {
    sessions: [live, done, empty, ...completed],
    sets: [...doneSets, liveSet],
    foods,
    metrics,
    protocols,
    doses,
    targets: { calories: 2250, protein_g: 180, carbs_g: null, fat_g: null },
  };
}

let cached: FixtureDb | null = null;
let cachedDay = "";

export function fixtures(today = chicagoToday()): FixtureDb {
  if (!cached || cachedDay !== today) {
    cached = buildFixtures(today);
    cachedDay = today;
  }
  return cached;
}
