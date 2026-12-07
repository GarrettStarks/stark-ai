"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ExerciseCard } from "@/components/performance/ExerciseCard";
import { RestClock } from "@/components/performance/RestClock";
import { Notice } from "@/components/hud/HudFrame";
import {
  completeSession,
  loadExerciseNames,
  loadLastHint,
  loadSession,
  logSet,
  renameSessionSets,
  undoSet,
} from "@/lib/data";
import { formatDay } from "@/lib/dates";
import { PROGRAM, SWAP_STORAGE_PREFIX, WARMUPS, normalizeSessionType, resolveExercises, sessionTitle, swapGroups } from "@/lib/program";
import { sessionSummary } from "@/lib/progression";
import type { LastHint, SetDraft, WorkoutSession, WorkoutSet } from "@/lib/types";

function readSwaps(id: string): Record<number, string> {
  try {
    const raw = window.localStorage.getItem(`${SWAP_STORAGE_PREFIX}${id}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const swaps: Record<number, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string") swaps[Number(key)] = value;
    }
    return swaps;
  } catch {
    return {};
  }
}

function writeSwaps(id: string, swaps: Record<number, string>) {
  window.localStorage.setItem(`${SWAP_STORAGE_PREFIX}${id}`, JSON.stringify(swaps));
}

export function SessionLogger({ id }: { id: string }) {
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [swaps, setSwaps] = useState<Record<number, string>>({});
  const [hints, setHints] = useState<Record<string, LastHint | null>>({});
  const [hintLoading, setHintLoading] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [restToken, setRestToken] = useState(0);
  const hintsRef = useRef(hints);
  const inflight = useRef(new Set<string>());
  hintsRef.current = hints;

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    Promise.all([loadSession(id), loadExerciseNames()])
      .then(([bundle, history]) => {
        if (cancel) return;
        if (!bundle.session) {
          setMissing(true);
          return;
        }
        setSession(bundle.session);
        setSets(bundle.sets);
        setNames(history);
        setSwaps(readSwaps(id));
        if (bundle.session.status === "completed") {
          setSummary(sessionSummary(bundle.session.session_type, bundle.session.session_date, bundle.sets));
        }
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Failed to load session");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  const exercises = useMemo(
    () => (session ? resolveExercises(session.session_type, sets, swaps) : []),
    [session, sets, swaps],
  );
  const groups = useMemo(() => swapGroups(names), [names]);
  const dayKey = session ? normalizeSessionType(session.session_type) : null;
  const warmup = dayKey ? WARMUPS[dayKey] : undefined;

  useEffect(() => {
    if (!session || exercises.length === 0) return;
    let cancel = false;
    for (const exercise of exercises) {
      const name = exercise.name;
      if (name in hintsRef.current || inflight.current.has(name)) continue;
      inflight.current.add(name);
      setHintLoading((current) => ({ ...current, [name]: true }));
      loadLastHint(name, session.id)
        .then((hint) => {
          if (!cancel) setHints((current) => ({ ...current, [name]: hint }));
        })
        .catch(() => {
          if (!cancel) setHints((current) => ({ ...current, [name]: null }));
        })
        .finally(() => {
          inflight.current.delete(name);
          if (!cancel) setHintLoading((current) => ({ ...current, [name]: false }));
        });
    }
    return () => {
      cancel = true;
      inflight.current.clear();
    };
  }, [exercises, session]);

  async function onLog(draft: SetDraft) {
    const saved = await logSet(id, draft);
    setSets((current) => [...current, saved]);
    setNames((current) => (current.includes(draft.exercise_name) ? current : [...current, draft.exercise_name].sort((a, b) => a.localeCompare(b))));
    setRestToken((token) => token + 1);
  }

  async function onUndo(setId: string) {
    await undoSet(setId);
    setSets((current) => current.filter((set) => set.id !== setId));
  }

  async function onSwap(index: number, next: string) {
    const current = exercises[index];
    if (!session || !current || current.name === next) return;
    const existing = sets.filter((set) => set.exercise_name === current.name);
    if (existing.length > 0) {
      const confirmed = window.confirm(
        `"${current.name}" already has ${existing.length} set${existing.length === 1 ? "" : "s"} in this session.\n\nRename those sets to "${next}"?\n\nOK = rename · Cancel = keep old name and abort swap`,
      );
      if (!confirmed) return;
      await renameSessionSets(session.id, current.name, next);
      setSets((rows) => rows.map((set) => (set.exercise_name === current.name ? { ...set, exercise_name: next } : set)));
    }
    setSwaps((previous) => {
      const copy = { ...previous, [index]: next };
      const template = dayKey ? PROGRAM[dayKey][index] : undefined;
      if (template && template.name === next) delete copy[index];
      writeSwaps(session.id, copy);
      return copy;
    });
    setNames((rows) => (rows.includes(next) ? rows : [...rows, next].sort((a, b) => a.localeCompare(b))));
    setHints((current) => {
      const copy = { ...current };
      delete copy[next];
      return copy;
    });
  }

  async function finish() {
    if (!session) return;
    setCompleting(true);
    setError(null);
    try {
      const updated = await completeSession(session.id);
      setSession(updated);
      setSummary(sessionSummary(updated.session_type, updated.session_date, sets));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete session");
    } finally {
      setCompleting(false);
    }
  }

  async function copySummary() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard unavailable — select the summary text manually.");
    }
  }

  if (loading) return <p className="px-4 py-16 text-sm tracking-[0.18em] text-ink/65">Loading session…</p>;
  if (missing || !session) {
    return (
      <main className="mx-auto max-w-lg px-4 py-10">
        <p className="text-alert">{error ?? "Session not found"}</p>
        <Link href="/" className="mt-4 inline-block text-gold-ink">
          ← Home
        </Link>
      </main>
    );
  }

  const completed = session.status === "completed";

  return (
    <main className="app-screen mx-auto w-full max-w-lg px-4 pb-52 pt-6">
      <header className="mb-5">
        <Link href="/" className="text-sm text-gold-ink">
          ← Home
        </Link>
        <h1 className="mt-2 font-display text-3xl text-ink">{sessionTitle(session.session_type)}</h1>
        <p className="mt-1 text-sm capitalize text-ink/65">
          {formatDay(session.session_date, true)} · {session.status.replace("_", " ")}
        </p>
        <p className="mt-1 font-mono text-[10px] text-ink/35">session {session.id}</p>
      </header>
      {error ? (
        <div className="mb-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      {completed && summary ? (
        <section className="mb-6 border border-gold/40 bg-gold/10 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg text-ink">Session summary</h2>
            <button type="button" onClick={() => void copySummary()} className="h-10 rounded-full bg-gold px-4 text-sm font-semibold text-white">
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap bg-sand p-3 font-mono text-xs leading-relaxed text-ink/75">{summary}</pre>
          <Link href="/" className="mt-4 flex h-12 items-center justify-center rounded-full bg-sand text-sm font-semibold text-ink">
            Back to command
          </Link>
        </section>
      ) : null}
      {warmup ? <p className="mb-4 border border-line bg-sand px-3 py-3 text-sm leading-snug text-ink/70">{warmup}</p> : null}
      {exercises.length === 0 ? (
        <p className="text-sm text-ink/65">
          No program mapped for session type &quot;{session.session_type}&quot;. You can still view logged sets below.
        </p>
      ) : (
        <div className="space-y-4">
          {exercises.map((exercise, index) => (
            <ExerciseCard
              key={`${index}:${exercise.name}`}
              exercise={exercise}
              index={index}
              sets={sets.filter((set) => set.exercise_name === exercise.name)}
              swapGroups={groups}
              lastHint={hints[exercise.name] ?? null}
              hintLoading={Boolean(hintLoading[exercise.name]) && !(exercise.name in hints)}
              disabled={completed}
              onLog={onLog}
              onUndo={onUndo}
              onSwap={(name) => onSwap(index, name)}
            />
          ))}
        </div>
      )}
      {!completed ? (
        <button
          type="button"
          onClick={() => void finish()}
          disabled={completing}
          className="mt-6 h-14 w-full rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-50"
        >
          {completing ? "Completing…" : "Complete session"}
        </button>
      ) : null}
      {!completed ? <RestClock token={restToken} /> : null}
    </main>
  );
}
