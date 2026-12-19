"use client";

import Link from "next/link";

const BRASS = "#d4b36a";
const IVORY = "#f4efe4";
const GLASS = "rgba(8, 36, 46, 0.28)";

export function NauticalFuelGauges({
  calories,
  calorieMax,
  protein,
  proteinMax,
}: {
  calories: number;
  calorieMax: number | null;
  protein: number;
  proteinMax: number | null;
}) {
  return (
    <Link href="/health" className="flex w-full flex-row items-start justify-between lg:w-auto lg:justify-start lg:gap-3" aria-label="Open fuel">
      <NauticalGauge value={calories} max={calorieMax} label="Calories" unit="kcal" />
      <NauticalGauge value={protein} max={proteinMax} label="Protein" unit="g" />
    </Link>
  );
}

export function NauticalTrainingCluster({
  in7,
  in28,
  perWeek,
}: {
  in7: number;
  in28: number;
  perWeek: number;
}) {
  return (
    <Link href="/health?screen=training" className="flex flex-col items-end gap-1.5" aria-label="Open training">
      <p className="pr-0.5 text-[10px] uppercase tracking-[0.22em] text-[#f4efe4]/80 drop-shadow-[0_1px_8px_rgba(8,28,36,0.55)]">
        Training
      </p>
      <div className="flex gap-1.5">
        <NauticalReadout value={String(in7)} label="7d" />
        <NauticalReadout value={String(in28)} label="28d" />
        <NauticalReadout value={perWeek.toFixed(1)} label="/wk" />
      </div>
    </Link>
  );
}

function NauticalGauge({
  value,
  max,
  label,
  unit,
}: {
  value: number;
  max: number | null;
  label: string;
  unit: string;
}) {
  const safeMax = max && max > 0 ? max : null;
  const ratio = safeMax ? Math.max(0, Math.min(1, value / safeMax)) : 1;
  const count = 36;
  const lit = Math.round(ratio * count);
  const ticks = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const cardinal = index % 9 === 0;
    const inner = cardinal ? 39 : 42;
    return {
      x1: 60 + Math.cos(angle) * inner,
      y1: 60 + Math.sin(angle) * inner,
      x2: 60 + Math.cos(angle) * 50,
      y2: 60 + Math.sin(angle) * 50,
      on: index < lit,
      cardinal,
    };
  });
  const readout = safeMax ? `${Math.round(value)} of ${Math.round(safeMax)} ${unit}` : `${Math.round(value)} ${unit}`;

  return (
    <div className="flex flex-col items-center" role="img" aria-label={`${label}, ${readout}`}>
      <svg width="84" height="84" viewBox="0 0 120 120" aria-hidden className="drop-shadow-[0_2px_10px_rgba(8,28,36,0.35)] sm:h-[92px] sm:w-[92px]">
        <circle cx="60" cy="60" r="56" fill={GLASS} stroke={BRASS} strokeWidth="2.2" />
        <circle cx="60" cy="60" r="51.5" fill="none" stroke="rgba(244,239,228,0.28)" strokeWidth="0.8" />
        <circle cx="60" cy="60" r="34" fill="rgba(6, 24, 32, 0.22)" stroke="rgba(212,179,106,0.55)" strokeWidth="1" />
        {ticks.map((tick, index) => (
          <line
            key={index}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.on ? BRASS : "rgba(244,239,228,0.28)"}
            strokeWidth={tick.cardinal ? 2.2 : 1.5}
            strokeLinecap="round"
          />
        ))}
        <text
          x="60"
          y="58"
          textAnchor="middle"
          fill={IVORY}
          fontSize="20"
          style={{ fontFamily: "var(--font-inter), sans-serif" }}
        >
          {Math.round(value)}
        </text>
        <text x="60" y="73" textAnchor="middle" fill="rgba(244,239,228,0.7)" fontSize="8" letterSpacing="1">
          {safeMax ? `/ ${Math.round(safeMax)}` : unit}
        </text>
      </svg>
      <p className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-[#f4efe4]/80 drop-shadow-[0_1px_8px_rgba(8,28,36,0.55)]">
        {label}
      </p>
    </div>
  );
}

function NauticalReadout({ value, label }: { value: string; label: string }) {
  return (
    <div className="relative min-w-[3.4rem] rounded-md border border-[#d4b36a]/55 bg-[rgba(8,36,46,0.28)] px-2 py-1.5 text-center backdrop-blur-[2px]">
      <span aria-hidden className="absolute left-1 top-1 h-1.5 w-1.5 border-l border-t border-[#d4b36a]/80" />
      <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 border-r border-t border-[#d4b36a]/80" />
      <span aria-hidden className="absolute bottom-1 left-1 h-1.5 w-1.5 border-b border-l border-[#d4b36a]/80" />
      <span aria-hidden className="absolute bottom-1 right-1 h-1.5 w-1.5 border-b border-r border-[#d4b36a]/80" />
      <p className="font-display text-xl tabular-nums leading-none text-[#f4efe4]">{value}</p>
      <p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-[#f4efe4]/70">{label}</p>
    </div>
  );
}
