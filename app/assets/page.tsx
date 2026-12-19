import type { Metadata } from "next";
import { AssetsBoard } from "@/components/assets/AssetsBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Assets" };

type Screen = "vehicles" | "property" | "personal" | "add";

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  const { screen } = await searchParams;
  const initialScreen: Screen =
    screen === "property" || screen === "personal" || screen === "add" ? screen : "vehicles";
  return (
    <AppShell>
      <AssetsBoard initialScreen={initialScreen} />
    </AppShell>
  );
}
