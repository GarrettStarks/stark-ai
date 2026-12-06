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
  {
    code: "CLT",
    name: "Closet",
    href: "/closet",
    blurb: "Clothes, shoes, jewelry, and the rest of the closet",
    live: true,
  },
] as const;

export type ModuleCode = (typeof MODULES)[number]["code"];

export const NAV_LABELS: Record<string, string> = {
  "/": "Home",
  "/vitals": "Vitals",
  "/fuel": "Fuel",
  "/performance": "Training",
  "/operations": "Tasks",
  "/assets": "Assets",
  "/treasury": "Money",
  "/protocols": "Habits",
  "/intel": "Notes",
  "/closet": "Closet",
  "/account": "Account",
};

const TOGGLEABLE_CODES = new Set<ModuleCode>(MODULES.filter((mod) => mod.code !== "CMD").map((mod) => mod.code));

export const DEFAULT_ENABLED_MODULES: ModuleCode[] = ["FUL"];

export function navLabel(href: string) {
  const name = NAV_LABELS[href] ?? href;
  const mod = MODULES.find((item) => item.href === href);
  if (mod && !mod.live) return `${name} (Coming Soon)`;
  return name;
}

export function toggleableModules() {
  return MODULES.filter((mod) => mod.code !== "CMD");
}

export function enabledModulesFromMetadata(metadata: Record<string, unknown> | undefined | null): ModuleCode[] {
  if (!metadata || !Object.prototype.hasOwnProperty.call(metadata, "modules")) {
    return [...DEFAULT_ENABLED_MODULES];
  }
  return sanitizeModules(metadata.modules);
}

export function sanitizeModules(value: unknown): ModuleCode[] {
  if (!Array.isArray(value)) return [];
  const picked = new Set<ModuleCode>();
  for (const item of value) {
    if (typeof item === "string" && TOGGLEABLE_CODES.has(item as ModuleCode)) picked.add(item as ModuleCode);
  }
  return toggleableModules()
    .map((mod) => mod.code)
    .filter((code) => picked.has(code));
}

export function moduleByCode(code: ModuleCode) {
  return MODULES.find((mod) => mod.code === code)!;
}

export function moduleIsCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
