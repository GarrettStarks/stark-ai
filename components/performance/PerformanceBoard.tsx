"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { HudPanel, Notice } from "@/components/hud/HudFrame";
import { trainingCopy } from "@/lib/briefing";
import { cn } from "@/lib/cn";
import { loadPerformance, startSession, type PerformanceSnapshot } from "@/lib/data";
import { chicagoToday, formatDay, formatMonth, monthStamp } from "@/lib/dates";
import { DAYS, sessionTitle } from "@/lib/program";
import { metricSeries } from "@/lib/series";
import { monthCells, workoutWindow } from "@/lib/supplements";

export function PerformanceBoard() {
  const router = useRouter();
  const [data, setData] = useState<PerformanceSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState<(typeof DAYS)[number]["key"]>("A");
  const [starting, setStarting] = useState(false);
  const today = chicagoToday();
  const [cursor, setCursor] = useState(() => monthStamp(today));

  useEffect(() => {
    let cancel = false;
    loadPerformance()
      .then((next) => {
        if (!cancel) setData(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Failed to load performance");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const completed = data.sessions.filter((session) => session.status === "completed");
    const training = workoutWindow(
      completed.map((session) => session.session_date),
      today,
    );
    const byDay = new Map<string, string[]>();
    for (const session of completed) {
      const letters = byDay.get(session.session_date) ?? [];
      letters.push(session.session_type === "catch-up" || session.session_type === "full-body" ? "X" : session.session_type.slice(0, 1).toUpperCase());
      byDay.set(session.session_date, letters);
    }
    const live = data.sessions
      .filter((session) => session.status === "in_progress")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const series = metricSeries(data.metrics);
    const latest = [...series].reverse().find((point) => point.weight != null);
    const waist = [...series].reverse().find((point) => point.waist != null);
    const peak = Math.max(1, ...training.buckets.map((bucket) => bucket.count));
    return { training, byDay, live, series, latest, waist, peak, cells: monthCells(cursor.year, cursor.month0) };
  }, [data, today, cursor]);

  async function start() {
    if (view?.live) {
      setStartError("Finish or resume the live session first.");
      return;
    }
    setStarting(true);
    setStartError(null);
    try {
      const chosen = DAYS.find((item) => item.key === day)!;
      const session = await startSession(chosen.sessionType);
      router.push(`/performance/session/${session.id}`);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Could not start workout");
      setStarting(false);
    }
  }

  function shift(delta: number) {
    setCursor((current) => {
      const next = new Date(Date.UTC(current.year, current.month0 + delta, 1));
      return { year: next.getUTCFullYear(), month0: next.getUTCMonth() };
    });
  }

  if (loading) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;
  if (error || !data || !view) return <p className="px-4 py-8 text-sm text-alert">{error ?? "Failed to load performance"}</p>;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <p className="text-[10px] uppercase tracking-[0.28em] text-gold-ink">PRF · Performance</p>
        <h1 className="mt-1 font-display text-3xl tracking-[0.12em] text-ink">Training</h1>
        <p className="mt-1 text-sm text-ink/60">Completed sessions · America/Chicago</p>
        {!data.linked ? <p className="mt-2 text-[10px] tracking-[0.16em] text-amber/80">Sample data · saving is off</p> : null}
      </header>

      <section>
        {view.live ? (
          <div className="mb-4 border border-gold/50 bg-gold/10 px-4 py-4">
            <p className="text-[10px] uppercase tracking-[0.2em] text-gold-ink">In progress</p>
            <p className="mt-1 font-display text-xl text-ink">{sessionTitle(view.live.session_type)}</p>
            <p className="text-sm text-ink/65">{formatDay(view.live.session_date, true)}</p>
            <Link
              href={`/performance/session/${view.live.id}`}
              className="mt-4 flex h-12 items-center justify-center rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase"
            >
              Resume workout
            </Link>
          </div>
        ) : null}
        <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-ink/50">Choose day</p>
        <div className="grid grid-cols-2 gap-2">
          {DAYS.map((item) => {
            const selected = day === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setDay(item.key)}
                className={cn(
                  "min-h-[5.25rem] rounded-2xl border px-3 py-3 text-left",
                  selected ? "border-gold bg-gold/12" : "border-line bg-sand",
                )}
              >
                <span className="block font-display text-xl text-ink">{item.label}</span>
                <span className="mt-1 block text-sm text-ink/65">{item.subtitle}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void start()}
          disabled={starting || Boolean(view.live)}
          className="mt-3 h-14 w-full rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:cursor-not-allowed disabled:opacity-40"
        >
          {starting ? "Creating session…" : view.live ? "Finish or resume first" : "Start workout"}
        </button>
        {startError ? (
          <div className="mt-3">
            <Notice>{startError}</Notice>
          </div>
        ) : null}
      </section>

      <HudPanel eyebrow="Completed sessions" title="Workouts">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="7d" value={String(view.training.in7)} />
          <Stat label="28d" value={String(view.training.in28)} />
          <Stat label="/wk avg" value={view.training.perWeek.toFixed(1)} />
        </div>
        <p className="mt-3 text-sm text-ink/80">{trainingCopy(view.training.in7, view.training.perWeek)}</p>
        <div className="mt-4 flex h-24 items-end gap-2">
          {view.training.buckets.map((bucket) => (
            <div key={bucket.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums text-ink/65">{bucket.count}</span>
              <span className="w-full bg-gold" style={{ height: `${Math.max(6, (bucket.count / view.peak) * 100)}%` }} />
              <span className="text-[10px] uppercase tracking-wider text-ink/45">{bucket.label}</span>
            </div>
          ))}
        </div>
      </HudPanel>

      <HudPanel eyebrow="Completed versus the A / B / C days you actually logged" title="Month">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="h-10 w-10 rounded-full border border-line" onClick={() => shift(-1)} aria-label="Previous month">
            ‹
          </button>
          <p className="font-display text-ink">{formatMonth(cursor.year, cursor.month0)}</p>
          <button type="button" className="h-10 w-10 rounded-full border border-line" onClick={() => shift(1)} aria-label="Next month">
            ›
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wider text-ink/40">
          {["S", "M", "T", "W", "T", "F", "S"].map((label, index) => (
            <div key={`${label}-${index}`}>{label}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {view.cells.map((cell, index) => {
            if (!cell.day) return <div key={`pad-${index}`} className="min-h-12" />;
            const letters = view.byDay.get(cell.day) ?? [];
            return (
              <div
                key={cell.day}
                className={cn(
                  "flex min-h-12 flex-col border p-1",
                  cell.day === today ? "border-gold/70 bg-gold/10" : "border-line bg-white",
                )}
              >
                <span className={cn("text-[10px] tabular-nums", cell.day === today ? "text-gold-ink" : "text-ink/40")}>
                  {Number(cell.day.slice(8))}
                </span>
                <span className="font-display text-[11px] tracking-wider text-gold-ink">{letters.join("")}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-ink/45">A push · B pull · C legs · X catch-up. Empty days were not logged.</p>
      </HudPanel>

      <HudPanel eyebrow="Body weight from body_metrics" title="Mass">
        <MassChart series={view.series} />
        <p className="mt-3 text-sm tabular-nums text-ink/75">
          {view.latest?.weight != null ? `${view.latest.weight.toFixed(1)} lb` : "No body metrics logged yet."}
          {view.latest?.avg7 != null ? ` · 7-day ${view.latest.avg7.toFixed(1)}` : ""}
        </p>
        <p className="mt-1 text-sm text-ink/65">
          {view.waist?.waist != null ? `Waist ${view.waist.waist.toFixed(1)} in` : "No waist measurement yet."}
        </p>
      </HudPanel>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line px-2 py-3 text-center">
      <p className="font-display text-2xl tabular-nums text-ink">{value}</p>
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink/50">{label}</p>
    </div>
  );
}

function MassChart({ series }: { series: ReturnType<typeof metricSeries> }) {
  const weights = series.map((point) => point.weight).filter((value): value is number => value != null);
  if (weights.length < 2) return null;
  const min = Math.min(...weights) - 0.6;
  const max = Math.max(...weights) + 0.6;
  const width = 320;
  const height = 96;
  const span = Math.max(series.length - 1, 1);
  const point = (index: number, value: number) => {
    const x = (index / span) * width;
    const y = height - ((value - min) / (max - min)) * height;
    return `${x},${y}`;
  };
  const weightLine = series
    .map((item, index) => (item.weight == null ? null : point(index, item.weight)))
    .filter(Boolean)
    .join(" ");
  const avgLine = series
    .map((item, index) => (item.avg7 == null ? null : point(index, item.avg7)))
    .filter(Boolean)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-28 w-full" role="img" aria-label="Weight over time">
      <polyline fill="none" stroke="rgba(90,74,48,0.45)" strokeWidth="1.5" points={avgLine} />
      <polyline fill="none" stroke="#b68b3a" strokeWidth="2" points={weightLine} />
    </svg>
  );
}
