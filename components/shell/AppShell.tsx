"use client";

import type { ReactNode } from "react";
import { ModuleDock } from "@/components/hud/ModuleDock";

export function AppShell({ children, mode = "board" }: { children: ReactNode; mode?: "board" | "session" }) {
  if (mode === "session") {
    return <div className="app-screen">{children}</div>;
  }
  return (
    <div className="app-screen lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)]">
      <ModuleDock />
      <div className="pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
    </div>
  );
}
