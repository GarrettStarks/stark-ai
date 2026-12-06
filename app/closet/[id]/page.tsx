import type { Metadata } from "next";
import { ClosetDetail } from "@/components/closet/ClosetDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Closet" };

export default async function ClosetItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <ClosetDetail id={id} />
    </AppShell>
  );
}
