import { chicagoHour } from "@/lib/dates";
import type { MacroTotals, NutritionTargets } from "@/lib/types";

export function proteinIsShort(totals: MacroTotals, targets: NutritionTargets, hour = chicagoHour()): boolean {
  if (hour < 16) return false;
  if (totals.entries === 0) return true;
  return totals.protein < targets.protein_g * 0.7;
}

export function fuelCopy(totals: MacroTotals, targets: NutritionTargets, hour = chicagoHour()): string {
  const left = Math.max(0, Math.round(targets.protein_g - totals.protein));
  if (totals.entries === 0) {
    return hour < 11 ? "The plate is empty. Morning is a fine time to fix that." : "Nothing logged on the plate today.";
  }
  if (totals.protein >= targets.protein_g) return "Protein is covered. Try not to look surprised.";
  if (proteinIsShort(totals, targets, hour)) return `Protein is short by ${left}g. The rest of the day is not.`;
  return `${left}g of protein still open.`;
}

export function trainingCopy(in7: number, perWeek: number): string {
  if (in7 === 0) return "No completed session in seven days. The iron has noticed.";
  return `${in7} completed in seven days. ${perWeek.toFixed(1)} per week across the last four.`;
}

export function systemLine(input: {
  linked: boolean;
  live: boolean;
  proteinShort: boolean;
  doseDue: boolean;
  trainingQuiet: boolean;
}): { text: string; tone: "ok" | "warn" | "live" } {
  if (!input.linked) return { text: "LINK STANDBY", tone: "warn" };
  if (input.live) return { text: "SESSION LIVE", tone: "live" };
  if (input.proteinShort) return { text: "FUEL SHORT", tone: "warn" };
  if (input.doseDue) return { text: "DOSE DUE", tone: "warn" };
  if (input.trainingQuiet) return { text: "TRAINING QUIET", tone: "warn" };
  return { text: "ALL SYSTEMS OPERATIONAL", tone: "ok" };
}
