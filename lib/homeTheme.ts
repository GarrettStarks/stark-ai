export const HOME_THEMES = [
  { id: "default", label: "Default", blurb: "The current home screen." },
  { id: "stark-flexplorer", label: "STARK Flexplorer", blurb: "Yacht view that orbits as you scroll." },
] as const;

export type HomeTheme = (typeof HOME_THEMES)[number]["id"];

export function homeThemeFromMetadata(metadata: Record<string, unknown> | undefined | null): HomeTheme {
  return metadata?.home_theme === "stark-flexplorer" ? "stark-flexplorer" : "default";
}

export function sanitizeHomeTheme(value: unknown): HomeTheme {
  return value === "stark-flexplorer" ? "stark-flexplorer" : "default";
}
