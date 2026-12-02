"use client";

import type { ReactNode } from "react";
import { ModuleDock } from "@/components/hud/ModuleDock";

export function AppShell({ children, mode = "board" }: { children: ReactNode; mode?: "board" | "session" }) {
  if (mode === "session") {
    return <div className="min-h-dvh">{children}</div>;
  }
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[7.75rem_minmax(0,1fr)]">
      <ModuleDock />
      <div className="pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
    </div>
  );
}
