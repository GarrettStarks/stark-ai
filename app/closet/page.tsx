import type { Metadata } from "next";
import { ClosetBoard } from "@/components/closet/ClosetBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Closet" };

export default async function ClosetPage({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  const { screen } = await searchParams;
  const initialScreen = screen === "outfits" || screen === "orders" || screen === "returns" || screen === "wishlist" || screen === "inspo" ? screen : "closet";
  return (
    <AppShell>
      <ClosetBoard initialScreen={initialScreen} />
    </AppShell>
  );
}
