export const CHICAGO = "America/Chicago";

export function chicagoDay(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CHICAGO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function chicagoToday(now = new Date()): string {
  return chicagoDay(now);
}

export function chicagoHour(now = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone: CHICAGO,
    hour: "numeric",
    hourCycle: "h23",
  })
    .formatToParts(now)
    .find((part) => part.type === "hour")?.value;
  return Number(hour ?? "0");
}

export function dateAtNoon(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date, 12, 0, 0));
}

export function addDays(day: string, delta: number): string {
  const date = dateAtNoon(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function formatDay(day: string, withWeekday = false): string {
  return dateAtNoon(day).toLocaleDateString("en-US", {
    weekday: withWeekday ? "short" : undefined,
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatMonth(year: number, month0: number): string {
  return new Date(Date.UTC(year, month0, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

export function monthStamp(day: string): { year: number; month0: number } {
  const [year, month] = day.split("-").map(Number);
  return { year, month0: month - 1 };
}

export function isoAtChicagoNoon(day: string): string {
  return `${day}T18:00:00.000Z`;
}
