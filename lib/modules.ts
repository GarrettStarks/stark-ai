export const MODULES = [
  {
    code: "CMD",
    name: "Command",
    href: "/",
    blurb: "Central dashboard, daily briefing and AI assistant",
    live: true,
  },
  {
    code: "VTL",
    name: "Vitals",
    href: "/vitals",
    blurb: "Health, sleep, recovery and biometric data",
    live: false,
  },
  {
    code: "FUL",
    name: "Fuel",
    href: "/fuel",
    blurb: "Nutrition, calories, macros and meal planning",
    live: true,
  },
  {
    code: "PRF",
    name: "Performance",
    href: "/performance",
    blurb: "Fitness, workouts and physical improvement",
    live: true,
  },
  {
    code: "OPS",
    name: "Operations",
    href: "/operations",
    blurb: "Calendar, tasks, projects and responsibilities",
    live: false,
  },
  {
    code: "AST",
    name: "Assets",
    href: "/assets",
    blurb: "Vehicles, equipment, property and maintenance",
    live: false,
  },
  {
    code: "TRY",
    name: "Treasury",
    href: "/treasury",
    blurb: "Personal finances, spending and net worth",
    live: false,
  },
  {
    code: "PRT",
    name: "Protocols",
    href: "/protocols",
    blurb: "Habits, routines and recurring automations",
    live: false,
  },
  {
    code: "INT",
    name: "Intel",
    href: "/intel",
    blurb: "Personal knowledge, documents and research",
    live: false,
  },
] as const;

export type ModuleCode = (typeof MODULES)[number]["code"];

export function moduleByCode(code: ModuleCode) {
  return MODULES.find((mod) => mod.code === code)!;
}

export function moduleIsCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
