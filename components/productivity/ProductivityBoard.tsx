"use client";

import { useState } from "react";
import { ProjectList } from "@/components/productivity/ProjectList";
import { TaskList } from "@/components/productivity/TaskList";
import { cn } from "@/lib/cn";

type Screen = "tasks" | "projects";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "tasks", label: "Tasks" },
  { id: "projects", label: "Projects" },
];

export function ProductivityBoard({ initialScreen = "tasks" }: { initialScreen?: Screen }) {
  const [screen, setScreen] = useState<Screen>(initialScreen);

  function openScreen(next: Screen) {
    setScreen(next);
    const url = next === "tasks" ? "/productivity" : "/productivity?screen=projects";
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(window.history.state, "", url);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <h1 className="font-display text-3xl text-ink">Productivity</h1>
        <p className="mt-1 text-sm text-ink/60">
          {screen === "projects" ? "Notes, files, and the tasks that belong to a project." : "Tasks for now, later, and on a repeat."}
        </p>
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
      {screen === "tasks" ? <TaskList /> : <ProjectList />}
    </div>
  );
}
