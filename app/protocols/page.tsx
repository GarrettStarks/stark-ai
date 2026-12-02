import type { Metadata } from "next";
import { StandbyPlate } from "@/components/modules/StandbyPlate";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Protocols" };

export default function Page() {
  return (
    <AppShell>
      <StandbyPlate code="PRT" />
    </AppShell>
  );
}
