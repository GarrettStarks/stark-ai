import type { Metadata } from "next";
import { PerformanceBoard } from "@/components/performance/PerformanceBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Performance" };

export default function PerformancePage() {
  return (
    <AppShell>
      <PerformanceBoard />
    </AppShell>
  );
}
