export const MODULES = [
  {
    code: "CMD",
    name: "Command",
    href: "/",
    blurb: "Central dashboard, daily briefing and AI assistant",
    live: true,
  },
  {
    code: "HLT",
    name: "Health",
    href: "/health",
    blurb: "Nutrition, training, and recovery",
    live: true,
  },
  {
    code: "PRD",
    name: "Productivity",
    href: "/productivity",
    blurb: "Tasks, projects, and shared notes",
    live: true,
  },
  {
    code: "FIN",
    name: "Finance",
    href: "/finance",
    blurb: "Net worth, assets, liabilities, and daily value history",
    live: true,
  },
  {
    code: "AST",
    name: "Assets",
    href: "/assets",
    blurb: "Vehicles, property, personal items, maintenance, and market value",
    live: true,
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
  "/health": "Health",
  "/productivity": "Productivity",
  "/finance": "Finance",
  "/assets": "Assets",
  "/closet": "Closet",
  "/account": "Account",
};

const TOGGLEABLE_CODES = new Set<ModuleCode>(MODULES.filter((mod) => mod.code !== "CMD").map((mod) => mod.code));

/** Saved menus from the previous module list still open the section they belong to now. */
const LEGACY_CODES: Record<string, ModuleCode> = {
  VTL: "HLT",
  FUL: "HLT",
  PRF: "HLT",
  OPS: "PRD",
  PRT: "PRD",
  INT: "PRD",
  TRY: "FIN",
};

export const DEFAULT_ENABLED_MODULES: ModuleCode[] = ["HLT"];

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
    if (typeof item !== "string") continue;
    const code = TOGGLEABLE_CODES.has(item as ModuleCode) ? (item as ModuleCode) : LEGACY_CODES[item];
    if (code && TOGGLEABLE_CODES.has(code)) picked.add(code);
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
