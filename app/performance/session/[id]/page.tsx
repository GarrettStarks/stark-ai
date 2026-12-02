import type { Metadata } from "next";
import { SessionLogger } from "@/components/performance/SessionLogger";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Session" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell mode="session">
      <SessionLogger id={id} />
    </AppShell>
  );
}
