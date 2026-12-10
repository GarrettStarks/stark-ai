"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ShareField } from "@/components/productivity/ShareField";
import { chicagoDay, formatDay } from "@/lib/dates";
import { createProject, listMembers, listProjects, type MemberProfile, type Project } from "@/lib/productivity";

const fieldClass = "h-11 w-full rounded-xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-gold";

export function ProjectList() {
  const { profile } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [title, setTitle] = useState("");
  const [sharedWith, setSharedWith] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancel = false;
    Promise.all([listProjects(), listMembers()])
      .then(([nextProjects, nextMembers]) => {
        if (cancel) return;
        setProjects(nextProjects);
        setMembers(nextMembers);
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

  async function add(event: FormEvent) {
    event.preventDefault();
    const next = title.trim();
    if (!next || adding) return;
    setAdding(true);
    setError(null);
    try {
      const project = await createProject(next, sharedWith);
      setProjects((current) => [project, ...current]);
      setTitle("");
      setSharedWith([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create that project.");
    } finally {
      setAdding(false);
    }
  }

  if (loading) return <p className="text-sm text-ink/55">Loading…</p>;

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(event) => void add(event)} className="space-y-3 rounded-2xl border border-line px-4 py-4">
        <label className="block">
          <span className="mb-1 block text-xs text-ink/50">New project</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Project title"
            autoComplete="off"
            className={fieldClass}
          />
        </label>
        {profile.id ? (
          <ShareField
            members={members}
            ownerId={profile.id}
            currentUserId={profile.id}
            sharedWith={sharedWith}
            disabled={adding}
            onChange={(userId, shared) =>
              setSharedWith((current) => (shared ? [...current, userId] : current.filter((id) => id !== userId)))
            }
          />
        ) : null}
        <button
          type="submit"
          disabled={adding || !title.trim()}
          className="h-11 rounded-full bg-gold px-4 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
        >
          Create
        </button>
      </form>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {projects.length === 0 ? <p className="text-sm text-ink/50">No projects yet.</p> : null}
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
    </div>
  );
}
