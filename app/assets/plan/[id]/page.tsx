import type { Metadata } from "next";
import { PlanDetail } from "@/components/assets/PlanDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Plan" };

export default async function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <PlanDetail id={id} />
    </AppShell>
  );
}
