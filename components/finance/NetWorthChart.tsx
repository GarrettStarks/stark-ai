"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { formatUsd, type ChartRange, type NetWorthPoint } from "@/lib/finance";

const RANGES: ChartRange[] = ["1W", "1M", "3M", "YTD", "1Y", "ALL"];
const WIDTH = 640;
const HEIGHT = 168;
const PAD = { left: 8, right: 8, top: 16, bottom: 8 };

export function NetWorthChart({
  series,
  range,
  onRange,
  valueKey = "netWorth",
}: {
  series: NetWorthPoint[];
  range: ChartRange;
  onRange: (range: ChartRange) => void;
  valueKey?: "netWorth" | "assets" | "liabilities";
}) {
  const gradId = useId();
  const [active, setActive] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-line bg-sand/40 text-sm text-ink/45">
          Add accounts to start a history chart.
        </div>
        <RangeRow range={range} onRange={onRange} />
      </div>
    );
  }

  const values = series.map((point) => point[valueKey]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, Math.abs(max) * 0.02, 1);
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const coords = series.map((point, index) => {
    const x = PAD.left + (series.length === 1 ? plotW / 2 : (index / (series.length - 1)) * plotW);
    const y = PAD.top + plotH - ((point[valueKey] - min) / span) * plotH;
    return { x, y, point };
  });

  const path = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const area = `${path} L${coords[coords.length - 1].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L${coords[0].x.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`;
  const tip = active != null ? coords[active] : coords[coords.length - 1];

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-40 w-full" role="img" aria-label="Net worth over time">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c6a046" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#c6a046" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradId})`} />
          <path d={path} fill="none" stroke="#c6a046" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={tip.x} cy={tip.y} r="5" fill="#fff" stroke="#c6a046" strokeWidth="2.5" />
          {coords.map((coord, index) => (
            <rect
              key={coord.point.day}
              x={coord.x - plotW / Math.max(series.length, 1) / 2}
              y={0}
              width={Math.max(plotW / Math.max(series.length, 1), 12)}
              height={HEIGHT}
              fill="transparent"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              tabIndex={0}
            />
          ))}
        </svg>
        {active != null ? (
          <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-full bg-ink px-3 py-1 text-xs text-white">
            {formatDay(series[active].day)} · {formatUsd(series[active][valueKey])}
          </div>
        ) : null}
      </div>
      <RangeRow range={range} onRange={onRange} />
    </div>
  );
}

function RangeRow({ range, onRange }: { range: ChartRange; onRange: (range: ChartRange) => void }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Chart range">
      {RANGES.map((item) => (
        <button
          key={item}
          type="button"
          role="tab"
          aria-selected={range === item}
          onClick={() => onRange(item)}
          className={cn(
            "h-8 min-w-11 rounded-full px-2.5 text-xs tracking-wide",
            range === item ? "bg-sand text-gold-ink ring-1 ring-gold" : "text-ink/45",
          )}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
