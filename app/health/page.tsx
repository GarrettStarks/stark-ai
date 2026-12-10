import type { Metadata } from "next";
import { HealthBoard } from "@/components/health/HealthBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Health" };

export default async function HealthPage({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  const { screen } = await searchParams;
  const initialScreen = screen === "training" ? "training" : "fuel";
  return (
    <AppShell>
      <HealthBoard initialScreen={initialScreen} />
    </AppShell>
  );
}
