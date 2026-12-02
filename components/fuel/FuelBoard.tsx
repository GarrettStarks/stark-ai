"use client";

import { useEffect, useMemo, useState } from "react";
import { HudPanel, Notice, SegmentRing } from "@/components/hud/HudFrame";
import { fuelCopy } from "@/lib/briefing";
import { cn } from "@/lib/cn";
import { foodsOnDay, loadFuel, logDose, type FuelSnapshot } from "@/lib/data";
import { chicagoToday, formatDay, formatMonth, monthStamp } from "@/lib/dates";
import { NutritionCharts } from "@/components/fuel/NutritionCharts";
import { nutritionSeries, type ChartSpan } from "@/lib/series";
import {
  compoundColor,
  compoundShort,
  doseTaken,
  dosesByDay,
  dueToday,
  isScheduled,
  monthAdherence,
  monthCells,
  sumMacros,
} from "@/lib/supplements";
import type { SupplementProtocol } from "@/lib/types";

export function FuelBoard() {
  const [fuel, setFuel] = useState<FuelSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [logging, setLogging] = useState<string | null>(null);
  const today = chicagoToday();
  const initial = monthStamp(today);
  const [cursor, setCursor] = useState(initial);
  const [selected, setSelected] = useState(today);
  const [span, setSpan] = useState<ChartSpan>(30);

  useEffect(() => {
    let cancel = false;
    loadFuel()
      .then((next) => {
        if (!cancel) setFuel(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Failed to load fuel");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const view = useMemo(() => {
    if (!fuel) return null;
    const series = nutritionSeries(fuel.foods, today, span);
    const dayFoods = foodsOnDay(fuel.foods, selected);
    const totals = sumMacros(dayFoods);
    const todayTotals = sumMacros(foodsOnDay(fuel.foods, today));
    const taken = dosesByDay(fuel.protocols, fuel.doses);
    const due = dueToday(fuel.protocols, taken, today);
    const cells = monthCells(cursor.year, cursor.month0);
    const adherence = monthAdherence(fuel.protocols, taken, cursor.year, cursor.month0, today);
    return { series, dayFoods, totals, todayTotals, taken, due, cells, adherence };
  }, [fuel, today, selected, cursor, span]);

  async function markDose(protocol: SupplementProtocol) {
    setLogging(protocol.id);
    setError(null);
    try {
      const dose = await logDose(protocol);
      setFuel((current) => (current ? { ...current, doses: [...current.doses, dose] } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log dose");
    } finally {
      setLogging(null);
    }
  }

  function shift(delta: number) {
    setCursor((current) => {
      const next = new Date(Date.UTC(current.year, current.month0 + delta, 1));
      return { year: next.getUTCFullYear(), month0: next.getUTCMonth() };
    });
  }

  if (loading) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-silver/70">ACQUIRING TELEMETRY…</p>;
  if (!fuel || !view) return <div className="px-4 py-8">{error ? <Notice>{error}</Notice> : null}</div>;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <p className="text-[10px] uppercase tracking-[0.28em] text-cyan">FUL · Fuel</p>
        <h1 className="mt-1 font-display text-3xl tracking-[0.12em] text-white">Nutrition</h1>
        <p className="mt-1 text-sm text-silver/65">
          Targets {fuel.targets.calories} kcal · {fuel.targets.protein_g} g protein · America/Chicago
        </p>
        {!fuel.linked ? <p className="mt-2 text-[10px] tracking-[0.16em] text-amber/80">FIXTURE TELEMETRY · WRITES OFFLINE</p> : null}
      </header>

      <HudPanel eyebrow={`Today · ${formatDay(today)}`} title="Intake">
        <div className="flex flex-wrap justify-around gap-3">
          <SegmentRing value={view.todayTotals.calories} max={fuel.targets.calories} label="Calories" unit="kcal" />
          <SegmentRing value={view.todayTotals.protein} max={fuel.targets.protein_g} label="Protein" unit="g" />
          <SegmentRing value={view.todayTotals.carbs} max={fuel.targets.carbs_g} label="Carbs" unit="g" />
          <SegmentRing value={view.todayTotals.fat} max={fuel.targets.fat_g} label="Fat" unit="g" />
        </div>
        <p className="mt-3 text-sm text-silver/85">{fuelCopy(view.todayTotals, fuel.targets)}</p>
      </HudPanel>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chart window">
        {([7, 30, 90, "all"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setSpan(option)}
            aria-pressed={span === option}
            className={cn(
              "h-10 px-3 text-sm font-semibold",
              span === option ? "bg-cyan text-[#071018]" : "border border-white/10 text-silver",
            )}
          >
            {option === "all" ? "All" : `${option}d`}
          </button>
        ))}
      </div>

      <NutritionCharts
        series={view.series}
        calorieTarget={fuel.targets.calories}
        proteinTarget={fuel.targets.protein_g}
        selected={selected}
        onSelect={setSelected}
      />

      <HudPanel eyebrow={formatDay(selected, true)} title="Log">
        {view.dayFoods.length === 0 ? (
          <p className="text-sm text-silver/60">No food logged.</p>
        ) : (
          <ul className="space-y-2">
            {view.dayFoods.map((food) => (
              <li key={food.id} className="flex items-start justify-between gap-3 border border-white/8 bg-black/25 px-3 py-2.5">
                <div>
                  <p className="text-sm text-white">{food.description || food.meal || "Entry"}</p>
                  <p className="text-xs text-silver/55">{food.meal ?? "Meal"}</p>
                </div>
                <p className="shrink-0 text-right text-sm tabular-nums text-silver/75">
                  {Math.round(Number(food.calories ?? 0))} kcal
                  <span className="block text-xs">{Math.round(Number(food.protein_g ?? 0))}g protein</span>
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs tabular-nums text-silver/55">
          {Math.round(view.totals.calories)} kcal · P {Math.round(view.totals.protein)} · C {Math.round(view.totals.carbs)} · F{" "}
          {Math.round(view.totals.fat)}
        </p>
      </HudPanel>

      <HudPanel eyebrow="Calendar by Chicago day · scheduled vs logged" title="Shots & supplements">
        <div className="mb-3 flex flex-wrap gap-2">
          {fuel.protocols.map((protocol) => (
            <span key={protocol.id} className="inline-flex items-center gap-1.5 border border-white/10 px-2 py-1 text-xs text-silver">
              <span className="h-2 w-2" style={{ background: compoundColor(protocol.compound) }} />
              {protocol.compound}
              <span className="text-silver/50">
                {protocol.dose_amount ?? "—"}
                {protocol.dose_unit ?? ""}
              </span>
            </span>
          ))}
        </div>
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="h-10 w-10 border border-white/10 text-silver" onClick={() => shift(-1)} aria-label="Previous month">
            ‹
          </button>
          <p className="font-display text-base text-white">{formatMonth(cursor.year, cursor.month0)}</p>
          <button type="button" className="h-10 w-10 border border-white/10 text-silver" onClick={() => shift(1)} aria-label="Next month">
            ›
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wider text-silver/45">
          {["S", "M", "T", "W", "T", "F", "S"].map((label, index) => (
            <div key={`${label}-${index}`}>{label}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {view.cells.map((cell, index) => {
            if (!cell.day) return <div key={`pad-${index}`} className="min-h-12" />;
            const future = cell.day > today;
            const past = cell.day < today;
            const keys = view.taken.get(cell.day);
            return (
              <div
                key={cell.day}
                className={cn("min-h-12 border p-1", cell.day === today ? "border-cyan/50 bg-cyan/10" : "border-white/8 bg-black/20")}
              >
                <p className={cn("text-[10px] tabular-nums", cell.day === today ? "text-cyan" : "text-silver/50")}>
                  {Number(cell.day.slice(8))}
                </p>
                <div className="mt-0.5 flex flex-wrap gap-0.5">
                  {fuel.protocols.map((protocol) => {
                    if (!isScheduled(protocol, cell.day!)) return null;
                    const taken = doseTaken(keys, protocol);
                    const color = compoundColor(protocol.compound);
                    if (taken) {
                      return (
                        <span
                          key={protocol.id}
                          title={`${protocol.compound} taken`}
                          className="flex h-3.5 w-3.5 items-center justify-center text-[8px] font-bold text-[#071018]"
                          style={{ background: color }}
                        >
                          ✓
                        </span>
                      );
                    }
                    if (future) {
                      return (
                        <span
                          key={protocol.id}
                          title={`${protocol.compound} scheduled`}
                          className="h-3.5 w-3.5 border opacity-40"
                          style={{ borderColor: color }}
                        />
                      );
                    }
                    return (
                      <span
                        key={protocol.id}
                        title={`${protocol.compound} ${past ? "missed" : "due"}`}
                        className="flex h-3.5 w-3.5 items-center justify-center border text-[8px] font-bold leading-none text-alert"
                        style={{ borderColor: color }}
                      >
                        {past ? "✕" : null}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-silver/55">
          <span>Taken</span>
          <span>Missed</span>
          <span>Upcoming</span>
        </div>
        <div className="mt-4 space-y-2">
          <p className="text-[10px] uppercase tracking-[0.16em] text-silver/55">Month adherence</p>
          {view.adherence.map((row) => (
            <div key={row.protocol.id} className="flex items-center justify-between gap-2 border border-white/8 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm text-silver">
                <span className="h-2.5 w-2.5 shrink-0" style={{ background: compoundColor(row.protocol.compound) }} />
                <span className="truncate">{row.protocol.compound}</span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-silver/70">
                {row.expected === 0 ? "—" : `${row.taken}/${row.expected} · ${row.pct}%`}
              </span>
            </div>
          ))}
        </div>
        {view.due.length > 0 ? (
          <div className="mt-4 border border-amber/40 bg-amber/10 p-3">
            <p className="mb-2 text-sm text-amber">Still due today</p>
            <div className="flex flex-col gap-2">
              {view.due.map((protocol) => (
                <button
                  key={protocol.id}
                  type="button"
                  disabled={logging === protocol.id}
                  onClick={() => void markDose(protocol)}
                  className="h-12 bg-amber text-sm font-bold text-[#1a1408] disabled:opacity-50"
                >
                  {logging === protocol.id ? "Logging…" : `Log ${compoundShort(protocol.compound)} now`}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {error ? (
          <div className="mt-3">
            <Notice>{error}</Notice>
          </div>
        ) : null}
      </HudPanel>
    </div>
  );
}
