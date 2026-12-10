"use client";

import { useState } from "react";
import { FuelBoard } from "@/components/fuel/FuelBoard";
import { PerformanceBoard } from "@/components/performance/PerformanceBoard";
import { cn } from "@/lib/cn";

type Screen = "fuel" | "training";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "fuel", label: "Fuel" },
  { id: "training", label: "Training" },
];

export function HealthBoard({ initialScreen = "fuel" }: { initialScreen?: Screen }) {
  const [screen, setScreen] = useState<Screen>(initialScreen);

  function openScreen(next: Screen) {
    setScreen(next);
    const url = next === "fuel" ? "/health" : "/health?screen=training";
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(window.history.state, "", url);
    }
  }

  const blurb =
    screen === "training"
      ? "Workouts, sessions, and the log around them."
      : "Nutrition, calories, macros, and supplements.";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <h1 className="font-display text-3xl text-ink">Health</h1>
        <p className="mt-1 text-sm text-ink/60">{blurb}</p>
      </header>
      <div className="flex min-w-0 gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
        {SCREENS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={screen === entry.id}
            onClick={() => openScreen(entry.id)}
            className={cn(
              "h-10 shrink-0 border-b-2 text-sm",
              screen === entry.id ? "border-gold text-ink" : "border-transparent text-ink/45",
            )}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {screen === "fuel" ? <FuelBoard /> : <PerformanceBoard />}
    </div>
  );
}
