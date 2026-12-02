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
    <section className={cn("relative bg-ink/80 px-4 py-4 shadow-[inset_0_0_0_1px_rgba(62,198,255,0.28)]", className)}>
      <span aria-hidden className="absolute left-0 top-0 h-3 w-3 border-l border-t border-cyan" />
      <span aria-hidden className="absolute right-0 top-0 h-3 w-3 border-r border-t border-cyan" />
      <span aria-hidden className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-cyan" />
      <span aria-hidden className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-cyan" />
      {eyebrow || title || code ? (
        <header className="mb-3 flex items-baseline justify-between gap-3">
          <div>
            {eyebrow ? <p className="text-[10px] uppercase tracking-[0.22em] text-silver/55">{eyebrow}</p> : null}
            {title ? <h2 className="font-display text-lg tracking-[0.08em] text-white">{title}</h2> : null}
          </div>
          {code ? <span className="font-display text-[10px] tracking-[0.28em] text-cyan">{code}</span> : null}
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
  const active = safeMax ? "#3ec6ff" : "rgba(197,206,214,0.45)";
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
            stroke={tick.on ? active : "rgba(197,206,214,0.22)"}
            strokeWidth="3"
          />
        ))}
        <text
          x="60"
          y="58"
          textAnchor="middle"
          fill="#f4f8fb"
          fontSize="20"
          style={{ fontFamily: "var(--font-orbitron), sans-serif" }}
        >
          {Math.round(value)}
        </text>
        <text x="60" y="74" textAnchor="middle" fill="#c5ced6" fontSize="8" letterSpacing="1">
          {safeMax ? `/ ${Math.round(safeMax)}` : unit}
        </text>
      </svg>
      <p className="text-[10px] uppercase tracking-[0.2em] text-silver/70">{label}</p>
    </div>
  );
}

export function Notice({ tone = "alert", children }: { tone?: "alert" | "warn"; children: ReactNode }) {
  const color = tone === "warn" ? "border-amber/50 text-amber" : "border-alert/50 text-alert";
  return <p className={cn("border px-3 py-3 text-sm leading-snug", color)}>{children}</p>;
}
