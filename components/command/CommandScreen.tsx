"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArcReactor } from "@/components/hud/ArcReactor";
import { HudPanel, Notice, SegmentRing } from "@/components/hud/HudFrame";
import { fuelCopy, proteinIsShort, systemLine, trainingCopy } from "@/lib/briefing";
import { cn } from "@/lib/cn";
import { foodsOnDay, loadHub, startSession, type HubSnapshot } from "@/lib/data";
import { chicagoToday, formatDay } from "@/lib/dates";
import { DAYS, sessionTitle } from "@/lib/program";
import { dueToday, dosesByDay, sumMacros, workoutWindow } from "@/lib/supplements";
import { metricSeries } from "@/lib/series";

export function CommandScreen() {
  const router = useRouter();
  const [hub, setHub] = useState<HubSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState<(typeof DAYS)[number]["key"]>("A");
  const [starting, setStarting] = useState(false);
  const today = chicagoToday();

  useEffect(() => {
    let cancel = false;
    loadHub()
      .then((next) => {
        if (!cancel) setHub(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Failed to load command");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const brief = useMemo(() => {
    if (!hub) return null;
    const foods = foodsOnDay(hub.foods, today);
    const totals = sumMacros(foods);
    const completed = hub.sessions.filter((session) => session.status === "completed").map((session) => session.session_date);
    const training = workoutWindow(completed, today);
    const due = dueToday(hub.protocols, dosesByDay(hub.protocols, hub.doses), today);
    const mass = metricSeries(hub.metrics).at(-1);
    const status = systemLine({
      linked: hub.linked,
      live: Boolean(hub.open),
      proteinShort: proteinIsShort(totals, hub.targets),
      doseDue: due.length > 0,
      trainingQuiet: training.in7 === 0,
    });
    return { totals, training, due, mass, status, foods };
  }, [hub, today]);

  async function start() {
    if (hub?.open) {
      setError("Finish or resume the live session first.");
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const chosen = DAYS.find((item) => item.key === day)!;
      const session = await startSession(chosen.sessionType);
      router.push(`/performance/session/${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start workout");
      setStarting(false);
    }
  }

  if (loading) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-silver/70">ACQUIRING TELEMETRY…</p>;
  if (!hub || !brief) return <div className="px-6 py-10">{error ? <Notice>{error}</Notice> : null}</div>;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,400px)_minmax(0,1fr)] lg:items-start lg:px-8 lg:py-10">
      <HudPanel code="FUL" eyebrow="Fuel" title="Today" className="order-2 lg:order-1">
        <div className="flex justify-around gap-2">
          <SegmentRing value={brief.totals.calories} max={hub.targets.calories} label="Calories" unit="kcal" />
          <SegmentRing value={brief.totals.protein} max={hub.targets.protein_g} label="Protein" unit="g" />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-silver/85">{fuelCopy(brief.totals, hub.targets)}</p>
        <p className="mt-2 text-xs tabular-nums text-silver/60">
          Carbs {Math.round(brief.totals.carbs)}g · Fat {Math.round(brief.totals.fat)}g
          {brief.due.length > 0 ? ` · ${brief.due.length} dose${brief.due.length === 1 ? "" : "s"} still due` : ""}
        </p>
        <Link href="/fuel" className="mt-4 inline-flex text-[11px] uppercase tracking-[0.2em] text-cyan">
          Open fuel
        </Link>
      </HudPanel>

      <div className="order-1 flex flex-col items-center lg:order-2">
        <ArcReactor className="mx-auto aspect-[640/420] w-[min(100%,16.5rem)] sm:w-[min(100%,22rem)] lg:w-full lg:max-w-md" />
        <h1 className="mt-2 font-display text-[1.7rem] tracking-[0.42em] text-white sm:text-3xl">S.T.A.R.K.</h1>
        <p className="mt-1 text-[10px] tracking-[0.28em] text-silver/70">PERSONAL INTELLIGENCE SYSTEM</p>
        <p
          className={cn(
            "mt-3 text-[11px] tracking-[0.22em]",
            brief.status.tone === "ok" ? "text-cyan" : brief.status.tone === "live" ? "text-cyan" : "text-amber",
          )}
        >
          <span aria-hidden className="mr-2 inline-block h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-current" />
          {brief.status.text}
        </p>
        {!hub.linked ? <p className="mt-2 text-[10px] tracking-[0.16em] text-amber/80">FIXTURE TELEMETRY · WRITES OFFLINE</p> : null}

        <div className="mt-6 w-full">
          {hub.open ? (
            <div className="mb-4 border border-cyan/40 bg-cyan/10 px-4 py-4">
              <p className="text-[10px] uppercase tracking-[0.2em] text-cyan">In progress</p>
              <p className="mt-1 font-display text-xl text-white">{sessionTitle(hub.open.session_type)}</p>
              <p className="text-sm text-silver/70">{formatDay(hub.open.session_date, true)}</p>
              <Link
                href={`/performance/session/${hub.open.id}`}
                className="mt-4 flex h-12 items-center justify-center bg-cyan text-base font-bold text-[#041018]"
              >
                Resume workout
              </Link>
            </div>
          ) : null}
          <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-silver/55">Choose day</p>
          <div className="grid grid-cols-2 gap-2">
            {DAYS.map((item) => {
              const selected = day === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setDay(item.key)}
                  className={cn(
                    "min-h-[5.25rem] border px-3 py-3 text-left",
                    selected ? "border-cyan bg-cyan/15 shadow-[inset_0_0_0_1px_rgba(62,198,255,0.35)]" : "border-white/10 bg-white/[0.03]",
                  )}
                >
                  <span className="block font-display text-xl text-white">{item.label}</span>
                  <span className="mt-1 block text-sm text-silver/70">{item.subtitle}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void start()}
            disabled={starting || Boolean(hub.open)}
            className="mt-3 h-14 w-full bg-silver text-lg font-bold text-[#071018] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {starting ? "Creating session…" : hub.open ? "Finish or resume first" : "Start workout"}
          </button>
          {error ? (
            <div className="mt-3">
              <Notice>{error}</Notice>
            </div>
          ) : null}
        </div>
      </div>

      <HudPanel code="PRF" eyebrow="Performance" title="Training" className="order-3">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="7d" value={String(brief.training.in7)} />
          <Stat label="28d" value={String(brief.training.in28)} />
          <Stat label="/wk" value={brief.training.perWeek.toFixed(1)} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-silver/85">{trainingCopy(brief.training.in7, brief.training.perWeek)}</p>
        <p className="mt-2 text-xs tabular-nums text-silver/60">
          {brief.mass?.weight != null ? `${brief.mass.weight.toFixed(1)} lb` : "No weight logged"}
          {brief.mass?.waist != null ? ` · waist ${brief.mass.waist.toFixed(1)} in` : ""}
          {brief.mass?.avg7 != null ? ` · 7-day ${brief.mass.avg7.toFixed(1)}` : ""}
        </p>
        <Link href="/performance" className="mt-4 inline-flex text-[11px] uppercase tracking-[0.2em] text-cyan">
          Open performance
        </Link>
      </HudPanel>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-white/10 px-2 py-2 text-center">
      <p className="font-display text-xl tabular-nums text-white">{value}</p>
      <p className="text-[10px] uppercase tracking-[0.16em] text-silver/55">{label}</p>
    </div>
  );
}
