"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import { chicagoDay, formatDay } from "@/lib/dates";
import { createProject, listProjects, type Project } from "@/lib/productivity";

const fieldClass = "h-11 w-full rounded-xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-gold";

export function ProjectList() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [composing, setComposing] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancel = false;
    listProjects()
      .then((nextProjects) => {
        if (!cancel) setProjects(nextProjects);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load projects.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (composing) titleRef.current?.focus();
  }, [composing]);

  function toggleComposer() {
    setComposing((open) => {
      if (open) setTitle("");
      return !open;
    });
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const next = title.trim();
    if (!next || adding) return;
    setAdding(true);
    setError(null);
    try {
      const project = await createProject(next);
      setProjects((current) => [project, ...current]);
      setTitle("");
      setComposing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create that project.");
    } finally {
      setAdding(false);
    }
  }

  if (loading) return <p className="text-sm text-ink/55">Loading…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <button
          type="button"
          aria-label={composing ? "Close new project" : "New project"}
          aria-expanded={composing}
          onClick={toggleComposer}
          className={cn("flex h-10 w-10 items-center justify-center rounded-full text-ink", composing && "bg-sand")}
        >
          <PlusIcon />
        </button>
      </div>
      {composing ? (
        <form onSubmit={(event) => void add(event)} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Project title</span>
            <input
              ref={titleRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Project title"
              autoComplete="off"
              className={fieldClass}
            />
          </label>
          <button
            type="submit"
            disabled={adding || !title.trim()}
            className="h-11 shrink-0 rounded-full bg-gold px-4 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
          >
            Create
          </button>
        </form>
      ) : null}
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {projects.length === 0 ? <p className="text-sm text-ink/50">No projects yet.</p> : null}
      {projects.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {projects.map((project) => (
            <li key={project.id}>
              <Link href={`/productivity/project/${project.id}`} className="flex items-baseline justify-between gap-3 py-3">
                <span className="text-base text-ink">{project.title}</span>
                <span className="shrink-0 text-sm text-ink/45">
                  {project.sharedWith.length ? "Shared · " : ""}
                  {formatDay(chicagoDay(project.updatedAt))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="h-5 w-5" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
