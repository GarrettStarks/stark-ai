import type { Metadata } from "next";
import { PlanTour } from "@/components/assets/PlanTour";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Tour" };

export default async function PlanTourPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell mode="session">
      <PlanTour id={id} />
    </AppShell>
  );
}
