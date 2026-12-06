import type { MacroTotals, SupplementDose, SupplementProtocol } from "@/lib/types";
import { addDays, chicagoDay, daysInMonth } from "@/lib/dates";

export function compoundKey(name: string): string {
  return name.toLowerCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ").trim();
}

export function compoundShort(name: string): string {
  if (/testosterone/i.test(name)) return "TRT";
  if (/cjc|ipamorelin/i.test(name)) return "CJC";
  if (/creatine/i.test(name)) return "Cre";
  if (/vitamin\s*d/i.test(name)) return "VitD";
  return name.slice(0, 4);
}

const COLORS: Record<string, string> = {
  trt: "#8c6a2f",
  cjc: "#3f3a34",
  cre: "#8d7350",
  vitd: "#6e5b3e",
};

export function compoundColor(name: string): string {
  return COLORS[compoundShort(name).toLowerCase()] ?? "#94a3b8";
}

export function scheduledWeekdays(protocol: SupplementProtocol): number[] {
  const frequency = (protocol.frequency ?? "").toLowerCase();
  const compound = compoundKey(protocol.compound);
  if (compound.includes("testosterone") || /wed.*sat|sat.*wed|twice weekly/.test(frequency)) return [3, 6];
  if (compound.includes("cjc") || compound.includes("ipamorelin") || /mon.?fri|5 on.?2 off|weeknight/.test(frequency)) {
    return [1, 2, 3, 4, 5];
  }
  if (/daily|every day|each day/.test(frequency)) return [0, 1, 2, 3, 4, 5, 6];
  const days = new Map<string, number>([
    ["sun", 0],
    ["sunday", 0],
    ["mon", 1],
    ["monday", 1],
    ["tue", 2],
    ["tues", 2],
    ["tuesday", 2],
    ["wed", 3],
    ["wednesday", 3],
    ["thu", 4],
    ["thur", 4],
    ["thursday", 4],
    ["fri", 5],
    ["friday", 5],
    ["sat", 6],
    ["saturday", 6],
  ]);
  const found = new Set<number>();
  for (const [token, weekday] of days) {
    if (new RegExp(`\\b${token}\\b`, "i").test(frequency)) found.add(weekday);
  }
  return [...found].sort((a, b) => a - b);
}

export function isScheduled(protocol: SupplementProtocol, day: string): boolean {
  const weekdays = scheduledWeekdays(protocol);
  if (weekdays.length === 0 || !protocol.active) return false;
  if (protocol.start_date && day < protocol.start_date) return false;
  if (protocol.end_date && day > protocol.end_date) return false;
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return weekdays.includes(weekday);
}

export function dosesByDay(protocols: SupplementProtocol[], doses: SupplementDose[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const dose of doses) {
    const day = chicagoDay(dose.taken_at);
    const keys = map.get(day) ?? new Set<string>();
    keys.add(compoundKey(dose.compound));
    if (dose.protocol_id) {
      const protocol = protocols.find((item) => item.id === dose.protocol_id);
      if (protocol) keys.add(compoundKey(protocol.compound));
    }
    map.set(day, keys);
  }
  return map;
}

export function doseTaken(dayKeys: Set<string> | undefined, protocol: SupplementProtocol): boolean {
  return Boolean(dayKeys?.has(compoundKey(protocol.compound)));
}

export function monthCells(year: number, month0: number): Array<{ day: string | null }> {
  const count = daysInMonth(year, month0);
  const first = `${year}-${String(month0 + 1).padStart(2, "0")}-01`;
  const lead = new Date(`${first}T12:00:00Z`).getUTCDay();
  const cells: Array<{ day: string | null }> = [];
  for (let index = 0; index < lead; index += 1) cells.push({ day: null });
  for (let date = 1; date <= count; date += 1) {
    cells.push({
      day: `${year}-${String(month0 + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`,
    });
  }
  return cells;
}

export function monthAdherence(
  protocols: SupplementProtocol[],
  taken: Map<string, Set<string>>,
  year: number,
  month0: number,
  today: string,
) {
  const count = daysInMonth(year, month0);
  return protocols
    .filter((protocol) => protocol.active)
    .map((protocol) => {
      let expected = 0;
      let hits = 0;
      for (let date = 1; date <= count; date += 1) {
        const day = `${year}-${String(month0 + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
        if (day > today || !isScheduled(protocol, day)) continue;
        expected += 1;
        if (doseTaken(taken.get(day), protocol)) hits += 1;
      }
      return {
        protocol,
        expected,
        taken: hits,
        pct: expected > 0 ? Math.round((hits / expected) * 100) : null,
      };
    });
}

export function dueToday(
  protocols: SupplementProtocol[],
  taken: Map<string, Set<string>>,
  today: string,
): SupplementProtocol[] {
  const keys = taken.get(today);
  return protocols.filter((protocol) => protocol.active && isScheduled(protocol, today) && !doseTaken(keys, protocol));
}

export function emptyMacros(): MacroTotals {
  return { calories: 0, protein: 0, carbs: 0, fat: 0, entries: 0 };
}

export function sumMacros(rows: Array<{ calories?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null }>): MacroTotals {
  return rows.reduce<MacroTotals>(
    (total, row) => ({
      calories: total.calories + Number(row.calories ?? 0),
      protein: total.protein + Number(row.protein_g ?? 0),
      carbs: total.carbs + Number(row.carbs_g ?? 0),
      fat: total.fat + Number(row.fat_g ?? 0),
      entries: total.entries + 1,
    }),
    emptyMacros(),
  );
}

export function workoutWindow(dates: string[], today: string) {
  const inRange = (start: string, end: string) => dates.filter((date) => date >= start && date <= end).length;
  const in7 = inRange(addDays(today, -6), today);
  const in28 = inRange(addDays(today, -27), today);
  const buckets = [];
  for (let weeksAgo = 3; weeksAgo >= 0; weeksAgo -= 1) {
    const end = addDays(today, -7 * weeksAgo);
    const start = addDays(end, -6);
    buckets.push({ label: weeksAgo === 0 ? "This wk" : `${weeksAgo}w ago`, count: inRange(start, end) });
  }
  return { in7, in28, perWeek: in28 / 4, buckets, total: dates.length };
}
