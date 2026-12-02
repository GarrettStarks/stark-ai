import type { Metadata } from "next";
import { FuelBoard } from "@/components/fuel/FuelBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Fuel" };

export default function FuelPage() {
  return (
    <AppShell>
      <FuelBoard />
    </AppShell>
  );
}
