import type { Metadata } from "next";
import { StandbyPlate } from "@/components/modules/StandbyPlate";
import { AppShell } from "@/components/shell/AppShell";
import type { ModuleCode } from "@/lib/modules";

export const metadata: Metadata = { title: "Vitals" };

export default function Page() {
  return (
    <AppShell>
      <StandbyPlate code={"VTL" satisfies ModuleCode} />
    </AppShell>
  );
}
