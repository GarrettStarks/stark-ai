import type { Metadata } from "next";
import { FinanceBoard } from "@/components/finance/FinanceBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Finance" };

type Screen = "overview" | "assets" | "liabilities" | "add-asset" | "add-liability";

export default async function Page({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  const { screen } = await searchParams;
  const initialScreen: Screen =
    screen === "assets" || screen === "liabilities" || screen === "add-asset" || screen === "add-liability"
      ? screen
      : "overview";

  return (
    <AppShell>
      <FinanceBoard initialScreen={initialScreen} />
    </AppShell>
  );
}
