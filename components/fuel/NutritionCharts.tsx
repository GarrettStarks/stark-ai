"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { HudPanel } from "@/components/hud/HudFrame";
import type { NutritionPoint } from "@/lib/series";

const WIDTH = 640;
const HEIGHT = 188;
const PAD = { left: 42, right: 8, top: 12, bottom: 26 };

const PROTEIN = "#f59e0b";
const CARBS = "#60a5fa";
const FAT = "#f472b6";
const AVERAGE = "rgba(197,206,214,0.72)";

type Active = { index: number; x: number };

export function NutritionCharts({
  series,
  calorieTarget,
  proteinTarget,
  selected,
  onSelect,
}: {
  series: NutritionPoint[];
  calorieTarget: number;
  proteinTarget: number;
  selected: string;
  onSelect: (day: string) => void;
}) {
  if (series.length === 0) {
    return <p className="text-sm text-silver/60">No food logged in this window.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <TrendChart
        eyebrow="Daily · 7-day average · target"
        title="Calories"
        series={series}
        valueKey="calories"
        avgKey="calAvg"
        color="#3ec6ff"
        target={calorieTarget}
        unit="kcal"
        selected={selected}
        onSelect={onSelect}
        legend={[
          { label: "Calories", color: "#3ec6ff" },
          { label: "7d avg", color: AVERAGE, dashed: true },
          { label: "Target", color: "#3ec6ff", dashed: true },
        ]}
      />
      <TrendChart
        eyebrow="Daily · 7-day average · target"
        title="Protein"
        series={series}
        valueKey="protein"
        avgKey="protAvg"
        color={PROTEIN}
        target={proteinTarget}
        unit="g"
        selected={selected}
        onSelect={onSelect}
        legend={[
          { label: "Protein", color: PROTEIN },
          { label: "7d avg", color: AVERAGE, dashed: true },
          { label: "Target", color: PROTEIN, dashed: true },
        ]}
      />
      <StackChart series={series} selected={selected} onSelect={onSelect} />
    </div>
  );
}

function TrendChart({
  eyebrow,
  title,
  series,
  valueKey,
  avgKey,
  color,
  target,
  unit,
  selected,
  onSelect,
  legend,
}: {
  eyebrow: string;
  title: string;
  series: NutritionPoint[];
  valueKey: "calories" | "protein";
  avgKey: "calAvg" | "protAvg";
  color: string;
  target: number;
  unit: string;
  selected: string;
  onSelect: (day: string) => void;
  legend: LegendItem[];
}) {
  const values = series.flatMap((point) => [point[valueKey], point[avgKey]]);
  const domain = yDomain(values, target);
  const daily = series.map((point, index) => {
    const value = point[valueKey];
    return value == null ? null : { x: xAt(index, series.length), y: yAt(value, domain) };
  });
  const average = series.map((point, index) => {
    const value = point[avgKey];
    return value == null ? null : `${xAt(index, series.length)},${yAt(value, domain)}`;
  });
  const targetY = yAt(target, domain);

  return (
    <HudPanel eyebrow={eyebrow} title={title}>
      <ChartSurface
        series={series}
        selected={selected}
        onSelect={onSelect}
        domain={domain}
        unit={unit}
        rows={(point) => [
          point[valueKey] == null ? null : { label: title, value: `${point[valueKey]} ${unit}`, color },
          point[avgKey] == null ? null : { label: "7d avg", value: `${point[avgKey]} ${unit}`, color: AVERAGE },
        ]}
      >
        <line x1={PAD.left} x2={WIDTH - PAD.right} y1={targetY} y2={targetY} stroke={color} strokeDasharray="4 4" strokeOpacity={0.55} />
        {segments(daily).map((points) => (
          <polyline key={points} fill="none" stroke={color} strokeWidth={2} points={points} />
        ))}
        <polyline fill="none" stroke={AVERAGE} strokeWidth={1.5} strokeDasharray="3 3" points={average.filter(Boolean).join(" ")} />
        {daily.map((point, index) => {
          if (!point) return null;
          const alone = !daily[index - 1] && !daily[index + 1];
          const isSelected = series[index]?.day === selected;
          if (!alone && !isSelected) return null;
          return <circle key={series[index].day} cx={point.x} cy={point.y} r={isSelected ? 3.5 : 2.4} fill={color} />;
        })}
      </ChartSurface>
      <Legend items={legend} />
    </HudPanel>
  );
}

function StackChart({
  series,
  selected,
  onSelect,
}: {
  series: NutritionPoint[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  const totals = series.map((point) => (point.entries > 0 ? (point.protein ?? 0) + (point.carbs ?? 0) + (point.fat ?? 0) : null));
  const domain = yDomain(totals, null);
  const slot = series.length <= 1 ? WIDTH - PAD.left - PAD.right : (WIDTH - PAD.left - PAD.right) / Math.max(series.length - 1, 1);
  const barWidth = Math.max(1.6, Math.min(16, slot * 0.62));

  return (
    <HudPanel eyebrow="Grams · protein, carbs, fat" title="Macros">
      <ChartSurface
        series={series}
        selected={selected}
        onSelect={onSelect}
        domain={domain}
        unit="g"
        rows={(point) =>
          point.entries === 0
            ? []
            : [
                { label: "Protein", value: `${point.protein ?? 0} g`, color: PROTEIN },
                { label: "Carbs", value: `${point.carbs ?? 0} g`, color: CARBS },
                { label: "Fat", value: `${point.fat ?? 0} g`, color: FAT },
              ]
        }
      >
        {series.map((point, index) => {
          if (point.entries === 0) return null;
          const x = xAt(index, series.length) - barWidth / 2;
          let cursor = 0;
          const layers = [
            { key: "protein", value: point.protein ?? 0, color: PROTEIN },
            { key: "carbs", value: point.carbs ?? 0, color: CARBS },
            { key: "fat", value: point.fat ?? 0, color: FAT },
          ];
          return (
            <g key={point.day}>
              {layers.map((layer) => {
                const y = yAt(cursor + layer.value, domain);
                const height = yAt(cursor, domain) - y;
                cursor += layer.value;
                if (height <= 0) return null;
                return <rect key={layer.key} x={x} y={y} width={barWidth} height={height} fill={layer.color} />;
              })}
            </g>
          );
        })}
      </ChartSurface>
      <Legend
        items={[
          { label: "Protein", color: PROTEIN },
          { label: "Carbs", color: CARBS },
          { label: "Fat", color: FAT },
        ]}
      />
    </HudPanel>
  );
}

function ChartSurface({
  series,
  selected,
  onSelect,
  domain,
  unit,
  rows,
  children,
}: {
  series: NutritionPoint[];
  selected: string;
  onSelect: (day: string) => void;
  domain: { min: number; max: number };
  unit: string;
  rows: (point: NutritionPoint) => Array<{ label: string; value: string; color: string } | null>;
  children: ReactNode;
}) {
  const [active, setActive] = useState<Active | null>(null);
  const labels = labelIndexes(series.length);
  const yTicks = [domain.max, (domain.max + domain.min) / 2, domain.min];
  const selectedIndex = series.findIndex((point) => point.day === selected);
  const hover = active ? series[active.index] : null;
  const hoverRows = hover ? rows(hover).filter((row): row is { label: string; value: string; color: string } => row != null) : [];

  function indexAt(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const span = WIDTH - PAD.left - PAD.right;
    const ratio = (x - PAD.left) / span;
    const index = Math.round(ratio * Math.max(series.length - 1, 0));
    return Math.min(series.length - 1, Math.max(0, index));
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-48 w-full cursor-pointer touch-pan-y"
        role="img"
        aria-label={`${series[0]?.label ?? ""} to ${series[series.length - 1]?.label ?? ""}. Select a day to open its log.`}
        onPointerMove={(event) => {
          if (event.pointerType === "touch") return;
          const index = indexAt(event);
          setActive({ index, x: xAt(index, series.length) });
        }}
        onPointerLeave={() => setActive(null)}
        onClick={(event) => onSelect(series[indexAt(event)].day)}
      >
        {yTicks.map((tick) => {
          const y = yAt(tick, domain);
          return (
            <g key={tick}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={PAD.left - 6} y={y + 4} textAnchor="end" fill="rgba(197,206,214,0.55)" fontSize={15}>
                {formatTick(tick, unit)}
              </text>
            </g>
          );
        })}
        {selectedIndex >= 0 ? (
          <line
            x1={xAt(selectedIndex, series.length)}
            x2={xAt(selectedIndex, series.length)}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
            stroke="#3ec6ff"
            strokeOpacity={0.35}
          />
        ) : null}
        {children}
        {labels.map((index) => (
          <text
            key={series[index].day}
            x={xAt(index, series.length)}
            y={HEIGHT - 6}
            textAnchor={index === 0 ? "start" : index === series.length - 1 ? "end" : "middle"}
            fill="rgba(197,206,214,0.55)"
            fontSize={15}
          >
            {series[index].label}
          </text>
        ))}
      </svg>
      {hover && hoverRows.length > 0 ? (
        <div
          className="pointer-events-none absolute top-2 z-10 border border-white/15 bg-[#07111d]/95 px-2 py-1.5 text-[11px] text-silver"
          style={{ left: `${(active!.x / WIDTH) * 100}%`, transform: active!.x > WIDTH * 0.62 ? "translateX(-110%)" : "translateX(8px)" }}
        >
          <p className="text-white">{hover.label}</p>
          {hoverRows.map((row) => (
            <p key={row.label} className="tabular-nums">
              <span style={{ color: row.color }}>{row.label}</span> {row.value}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Legend({ items }: { items: LegendItem[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-silver/65">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-4"
            style={{
              background: item.dashed ? "transparent" : item.color,
              borderTop: item.dashed ? `1.5px dashed ${item.color}` : undefined,
            }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

type LegendItem = { label: string; color: string; dashed?: boolean };

function yDomain(values: Array<number | null>, target: number | null) {
  const nums = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (target != null && target > 0) nums.push(target);
  const max = Math.max(1, ...nums);
  return { min: 0, max: max * 1.08 };
}

function yAt(value: number, domain: { min: number; max: number }) {
  const span = domain.max - domain.min || 1;
  const inner = HEIGHT - PAD.top - PAD.bottom;
  return PAD.top + inner - ((value - domain.min) / span) * inner;
}

function xAt(index: number, count: number) {
  const inner = WIDTH - PAD.left - PAD.right;
  if (count <= 1) return PAD.left + inner / 2;
  return PAD.left + (index / (count - 1)) * inner;
}

function segments(points: Array<{ x: number; y: number } | null>) {
  const paths: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length > 1) paths.push(current.join(" "));
    current = [];
  };
  for (const point of points) {
    if (!point) flush();
    else current.push(`${point.x},${point.y}`);
  }
  flush();
  return paths;
}

function labelIndexes(count: number) {
  if (count <= 1) return [0];
  if (count <= 7) return Array.from({ length: count }, (_, index) => index);
  const marks = [0, 0.33, 0.66, 1];
  return [...new Set(marks.map((mark) => Math.round(mark * (count - 1))))];
}

function formatTick(value: number, unit: string) {
  const rounded = Math.round(value);
  if (unit === "kcal" && rounded >= 1000) return `${(rounded / 1000).toFixed(rounded % 1000 === 0 ? 0 : 1)}k`;
  return String(rounded);
}
