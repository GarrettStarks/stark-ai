import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function HudPanel({
  code,
  title,
  eyebrow,
  children,
  className,
}: {
  code?: string;
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-line bg-white px-4 py-4 shadow-sm", className)}>
      {eyebrow || title || code ? (
        <header className="mb-3 flex items-baseline justify-between gap-3">
          <div>
            {eyebrow ? <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">{eyebrow}</p> : null}
            {title ? <h2 className="font-display text-2xl text-ink">{title}</h2> : null}
          </div>
          {code ? <span className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">{code}</span> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function SegmentRing({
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
  const count = 28;
  const lit = Math.round(ratio * count);
  const active = safeMax ? "#c6a046" : "rgba(22,22,22,0.28)";
  const ticks = Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    return {
      x1: 60 + Math.cos(angle) * 38,
      y1: 60 + Math.sin(angle) * 38,
      x2: 60 + Math.cos(angle) * 50,
      y2: 60 + Math.sin(angle) * 50,
      on: index < lit,
    };
  });
  const readout = safeMax ? `${Math.round(value)} of ${Math.round(safeMax)} ${unit}` : `${Math.round(value)} ${unit}`;
  return (
    <div className="flex flex-col items-center" role="img" aria-label={`${label}, ${readout}`}>
      <svg width="116" height="116" viewBox="0 0 120 120" aria-hidden>
        {ticks.map((tick, index) => (
          <line
            key={index}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.on ? active : "rgba(22,22,22,0.12)"}
            strokeWidth="3"
            strokeLinecap="round"
          />
        ))}
        <text x="60" y="58" textAnchor="middle" fill="#161616" fontSize="20" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
          {Math.round(value)}
        </text>
        <text x="60" y="74" textAnchor="middle" fill="#6d675f" fontSize="8" letterSpacing="1">
          {safeMax ? `/ ${Math.round(safeMax)}` : unit}
        </text>
      </svg>
      <p className="text-[10px] uppercase tracking-[0.16em] text-ink/55">{label}</p>
    </div>
  );
}

export function Notice({ tone = "alert", children }: { tone?: "alert" | "warn"; children: ReactNode }) {
  const color = tone === "warn" ? "border-amber/40 text-amber" : "border-alert/40 text-alert";
  return <p className={cn("rounded-xl border bg-white px-3 py-3 text-sm leading-snug", color)}>{children}</p>;
}
