"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { tempoFor } from "@/lib/program";
import { formatWeight, smartDefault } from "@/lib/progression";
import type { Exercise, LastHint, SetDraft, SwapGroup, WorkoutSet } from "@/lib/types";

const CUSTOM = "__custom__";

export function ExerciseCard({
  exercise,
  index,
  sets,
  swapGroups,
  lastHint,
  hintLoading,
  disabled,
  onLog,
  onUndo,
  onSwap,
}: {
  exercise: Exercise;
  index: number;
  sets: WorkoutSet[];
  swapGroups: SwapGroup[];
  lastHint: LastHint | null;
  hintLoading: boolean;
  disabled: boolean;
  onLog: (draft: SetDraft) => Promise<void>;
  onUndo: (id: string) => Promise<void>;
  onSwap: (name: string) => Promise<void>;
}) {
  const ordered = useMemo(() => [...sets].sort((a, b) => a.set_number - b.set_number), [sets]);
  const nextNumber = ordered.length === 0 ? 1 : Math.max(...ordered.map((set) => set.set_number)) + 1;
  const suggestion = useMemo(() => smartDefault(exercise, ordered, lastHint), [exercise, ordered, lastHint]);
  const [reps, setReps] = useState(String(suggestion.reps));
  const [weight, setWeight] = useState(suggestion.weightLb == null ? "" : String(suggestion.weightLb));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [seen, setSeen] = useState("");
  const signature = [exercise.name, ordered.length, ordered.map((set) => set.id).join(","), lastHint?.sessionId ?? "none", hintLoading ? "loading" : "ready"].join("|");

  useEffect(() => {
    if ((hintLoading && ordered.length === 0 && !lastHint) || seen === signature) return;
    const next = smartDefault(exercise, ordered, lastHint);
    setReps(String(next.reps));
    setWeight(next.weightLb == null ? "" : String(next.weightLb));
    setSeen(signature);
  }, [signature, seen, exercise, ordered, lastHint, hintLoading]);

  const complete = ordered.length >= exercise.targetSets;
  const hintLine =
    hintLoading && !lastHint
      ? "Loading last time…"
      : lastHint
        ? `Last (${lastHint.sessionDate ? formatDay(lastHint.sessionDate) : "prior"}): ${lastHint.summary}`
        : "No prior sets logged";

  async function log() {
    setError(null);
    const repCount = Number(reps);
    if (!Number.isFinite(repCount) || repCount <= 0) {
      setError("Enter reps");
      return;
    }
    let load: number | null = null;
    if (exercise.bodyweight) {
      if (weight.trim() !== "") {
        const parsed = Number(weight);
        if (!Number.isFinite(parsed) || parsed < 0) {
          setError("Invalid weight");
          return;
        }
        load = parsed;
      }
    } else {
      if (weight.trim() === "") {
        setError("Enter weight (or leave blank only for BW lifts)");
        return;
      }
      const parsed = Number(weight);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError("Invalid weight");
        return;
      }
      load = parsed;
    }
    setBusy(true);
    try {
      await onLog({
        exercise_name: exercise.name,
        set_number: nextNumber,
        reps: Math.round(repCount),
        weight_lb: load,
        notes: exercise.bodyweight && load === null ? "BW" : null,
        tempo: tempoFor(exercise.notes),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log set");
    } finally {
      setBusy(false);
    }
  }

  async function undo(id: string) {
    setError(null);
    setBusy(true);
    try {
      await onUndo(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo");
    } finally {
      setBusy(false);
    }
  }

  async function applySwap(name: string) {
    const trimmed = name.trim();
    if (!trimmed || trimmed === exercise.name) {
      setCustomOpen(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSwap(trimmed);
      setCustomOpen(false);
      setCustomName("");
      setSeen("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Swap failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={cn("border px-4 py-4", complete ? "border-cyan/40 bg-cyan/5" : "border-white/10 bg-white/[0.03]")}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.18em] text-silver/50">Exercise {index + 1}</p>
          <h2 className="font-display text-xl leading-tight text-white">{exercise.name}</h2>
          <p className="mt-1 text-sm text-silver/70">
            Target {exercise.targetSets}×{exercise.targetReps} @ {exercise.weightHint}
            {exercise.notes ? ` · ${exercise.notes}` : ""}
          </p>
          <p className="mt-1 text-sm text-cyan/90">{hintLine}</p>
        </div>
        <p className={cn("shrink-0 px-3 py-1 text-xs font-semibold tabular-nums", complete ? "bg-cyan/20 text-cyan" : "bg-white/8 text-silver")}>
          {ordered.length}/{exercise.targetSets}
        </p>
      </div>
      <div className="mb-3 flex gap-1" aria-hidden>
        {Array.from({ length: Math.max(exercise.targetSets, ordered.length) }, (_, pip) => (
          <span key={pip} className={cn("h-1.5 flex-1", pip < ordered.length ? "bg-cyan" : "bg-white/15")} />
        ))}
      </div>
      {!disabled ? (
        <div className="mb-3">
          <label className="block">
            <span className="mb-1 block text-[11px] uppercase tracking-wider text-silver/50">Swap exercise</span>
            <select
              value={customOpen ? CUSTOM : exercise.name}
              disabled={busy}
              onChange={(event) => {
                const value = event.target.value;
                if (value === CUSTOM) {
                  setCustomOpen(true);
                  return;
                }
                setCustomOpen(false);
                void applySwap(value);
              }}
              className="h-12 w-full appearance-none border border-white/15 bg-black/40 px-3 text-base text-white disabled:opacity-50"
            >
              <option value={exercise.name}>{exercise.name} (current)</option>
              {swapGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.names
                    .filter((name) => name !== exercise.name)
                    .map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                </optgroup>
              ))}
              <option value={CUSTOM}>Custom…</option>
            </select>
          </label>
          {customOpen ? (
            <div className="mt-2 flex gap-2">
              <input
                value={customName}
                onChange={(event) => setCustomName(event.target.value)}
                placeholder="New exercise name"
                disabled={busy}
                className="h-12 min-w-0 flex-1 border border-white/15 bg-black/30 px-3 text-base text-white"
              />
              <button
                type="button"
                disabled={busy || !customName.trim()}
                onClick={() => void applySwap(customName)}
                className="h-12 shrink-0 bg-cyan px-4 text-sm font-bold text-[#041018] disabled:opacity-40"
              >
                Use
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {ordered.length > 0 ? (
        <ul className="mb-3 space-y-2">
          {ordered.map((set) => (
            <li key={set.id} className="flex items-center justify-between gap-2 bg-black/30 px-3 py-2.5">
              <p className="text-sm text-silver">
                <span className="mr-2 font-semibold text-silver/50">Set {set.set_number} </span>
                <span className="tabular-nums">
                  {set.reps ?? "—"} reps × {formatWeight(set.weight_lb)}
                </span>
              </p>
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => void undo(set.id)}
                className="h-10 min-w-[4.5rem] bg-white/8 px-3 text-sm text-alert disabled:opacity-40"
              >
                Undo
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[11px] uppercase tracking-wider text-silver/50">Weight (lb)</span>
          <input
            inputMode="decimal"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            placeholder={exercise.bodyweight ? "BW" : undefined}
            disabled={disabled || busy}
            className="h-12 w-full border border-white/15 bg-black/30 px-3 text-lg tabular-nums text-white outline-none placeholder:text-silver/40 disabled:opacity-50"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] uppercase tracking-wider text-silver/50">Reps</span>
          <input
            inputMode="numeric"
            value={reps}
            onChange={(event) => setReps(event.target.value)}
            disabled={disabled || busy}
            className="h-12 w-full border border-white/15 bg-black/30 px-3 text-lg tabular-nums text-white outline-none disabled:opacity-50"
          />
        </label>
      </div>
      {!disabled ? (
        <p className="mt-1.5 text-[11px] leading-snug text-silver/55">
          {hintLoading && !lastHint && ordered.length === 0 ? "Loading smart defaults…" : suggestion.label}
        </p>
      ) : null}
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => void log()}
        className="mt-3 h-12 w-full scroll-mb-40 bg-cyan text-base font-bold text-[#041018] disabled:opacity-50"
      >
        {busy ? "Saving…" : `Log set ${nextNumber}`}
      </button>
      {error ? (
        <p className="mt-2 text-sm text-alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
