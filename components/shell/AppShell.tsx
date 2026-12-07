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
      <div className="board-pad">{children}</div>
    </div>
  );
}
