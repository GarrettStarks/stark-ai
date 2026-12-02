import type { Metadata } from "next";
import { StandbyPlate } from "@/components/modules/StandbyPlate";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Assets" };

export default function Page() {
  return (
    <AppShell>
      <StandbyPlate code="AST" />
    </AppShell>
  );
}
