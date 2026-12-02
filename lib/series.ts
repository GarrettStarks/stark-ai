import { addDays, chicagoDay, formatDay } from "@/lib/dates";
import type { BodyMetric, FoodLog, MacroTotals } from "@/lib/types";
import { emptyMacros } from "@/lib/supplements";

export type ChartSpan = 7 | 30 | 90 | "all";

export type NutritionPoint = {
  day: string;
  label: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  calAvg: number | null;
  protAvg: number | null;
  entries: number;
};

export function rolling(values: Array<number | null>, window: number): Array<number | null> {
  return values.map((_, index) => {
    const slice = values.slice(Math.max(0, index - window + 1), index + 1).filter((value): value is number => value != null);
    if (slice.length === 0) return null;
    return slice.reduce((sum, value) => sum + value, 0) / slice.length;
  });
}

function dayTotals(foods: FoodLog[], day: string): MacroTotals {
  return foods.reduce<MacroTotals>((total, food) => {
    if (chicagoDay(food.logged_at) !== day) return total;
    return {
      calories: total.calories + Number(food.calories ?? 0),
      protein: total.protein + Number(food.protein_g ?? 0),
      carbs: total.carbs + Number(food.carbs_g ?? 0),
      fat: total.fat + Number(food.fat_g ?? 0),
      entries: total.entries + 1,
    };
  }, emptyMacros());
}

export function foodSeries(foods: FoodLog[], today: string, days = 14) {
  const start = addDays(today, -(days - 1));
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(start, index);
    return { day, ...dayTotals(foods, day) };
  });
}

export function nutritionSeries(foods: FoodLog[], today: string, span: ChartSpan): NutritionPoint[] {
  let start = today;
  if (span === "all") {
    for (const food of foods) {
      const day = chicagoDay(food.logged_at);
      if (day < start) start = day;
    }
  } else {
    start = addDays(today, -(span - 1));
  }
  if (start > today) start = today;

  const byDay = new Map<string, MacroTotals>();
  for (const food of foods) {
    const day = chicagoDay(food.logged_at);
    const total = byDay.get(day) ?? emptyMacros();
    byDay.set(day, {
      calories: total.calories + Number(food.calories ?? 0),
      protein: total.protein + Number(food.protein_g ?? 0),
      carbs: total.carbs + Number(food.carbs_g ?? 0),
      fat: total.fat + Number(food.fat_g ?? 0),
      entries: total.entries + 1,
    });
  }

  const days: Array<MacroTotals & { day: string }> = [];
  for (let day = start, guard = 0; day <= today && guard < 2000; day = addDays(day, 1), guard += 1) {
    days.push({ day, ...(byDay.get(day) ?? emptyMacros()) });
  }

  const logged = (value: number, entries: number) => (entries > 0 ? Math.round(value) : null);
  const calories = days.map((day) => (day.entries > 0 ? day.calories : null));
  const protein = days.map((day) => (day.entries > 0 ? day.protein : null));
  const calAvg = rolling(calories, 7);
  const protAvg = rolling(protein, 7);

  return days.map((day, index) => ({
    day: day.day,
    label: formatDay(day.day),
    calories: logged(day.calories, day.entries),
    protein: logged(day.protein, day.entries),
    carbs: logged(day.carbs, day.entries),
    fat: logged(day.fat, day.entries),
    calAvg: calAvg[index] == null ? null : Math.round(calAvg[index]),
    protAvg: protAvg[index] == null ? null : Math.round(protAvg[index]),
    entries: day.entries,
  }));
}

export function metricSeries(metrics: BodyMetric[]) {
  const byDay = new Map<string, { day: string; weight: number | null; waist: number | null }>();
  for (const metric of [...metrics].sort((a, b) => a.measured_at.localeCompare(b.measured_at))) {
    const day = chicagoDay(metric.measured_at);
    byDay.set(day, { day, weight: metric.weight_lb, waist: metric.waist_in });
  }
  const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  const average = rolling(
    days.map((day) => day.weight),
    7,
  );
  return days.map((day, index) => ({ ...day, avg7: average[index] }));
}
