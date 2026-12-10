import type { Metadata } from "next";
import { ProductivityBoard } from "@/components/productivity/ProductivityBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Productivity" };

export default async function Page({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  const { screen } = await searchParams;
  const initialScreen = screen === "projects" ? "projects" : "tasks";
  return (
    <AppShell>
      <ProductivityBoard initialScreen={initialScreen} />
    </AppShell>
  );
}
