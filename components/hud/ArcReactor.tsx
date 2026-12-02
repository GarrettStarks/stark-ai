"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

export function ArcReactor({ className, caption = true }: { className?: string; caption?: boolean }) {
  const id = useId().replace(/:/g, "");
  const glow = `glow-${id}`;
  const core = `core-${id}`;
  return (
    <svg
      viewBox={caption ? "0 0 640 420" : "170 30 300 320"}
      className={cn("h-auto w-full", className)}
      role="img"
      aria-label="S.T.A.R.K. arc reactor"
    >
      <defs>
        <filter id={glow} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id={core} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#e7f9ff" />
          <stop offset="42%" stopColor="#3ec6ff" />
          <stop offset="100%" stopColor="#082033" />
        </radialGradient>
      </defs>
      <g filter={`url(#${glow})`}>
        <circle className="stark-spin" cx="320" cy="190" r="156" fill="none" stroke="#3ec6ff" strokeWidth="13" strokeDasharray="44 37.7" />
        <circle
          className="stark-spin-rev"
          cx="320"
          cy="190"
          r="138"
          fill="none"
          stroke="#8adfff"
          strokeOpacity="0.55"
          strokeWidth="4"
          strokeDasharray="16 18"
        />
        <circle className="stark-spin" cx="320" cy="190" r="122" fill="none" stroke="#b7efff" strokeWidth="1.6" strokeDasharray="1.4 7" />
        <circle cx="320" cy="190" r="106" fill="none" stroke="rgba(62,198,255,0.35)" strokeWidth="1" />
        <circle cx="320" cy="190" r="90" fill="none" stroke="rgba(197,206,214,0.28)" strokeWidth="1" />
        <line x1="320" y1="22" x2="320" y2="36" stroke="#c5ced6" strokeWidth="1.3" />
        <line x1="320" y1="344" x2="320" y2="358" stroke="rgba(197,206,214,0.4)" strokeWidth="1.2" />
        {caption ? (
          <g fill="none" stroke="#c5ced6" strokeWidth="1.4">
            <path d="M28 150 H52 M28 150 V174 M28 230 H52 M28 230 V206" />
            <path d="M612 150 H588 M612 150 V174 M612 230 H588 M612 230 V206" />
          </g>
        ) : null}
        {caption ? (
          <g fill="#c5ced6" style={{ fontFamily: "var(--font-orbitron), sans-serif" }}>
            <text x="64" y="196" fontSize="13" letterSpacing="2.2">
              SYS.01
            </text>
            <text x="500" y="196" fontSize="13" letterSpacing="2.4">
              ACTIVE
            </text>
          </g>
        ) : null}
        <circle className="stark-pulse" cx="320" cy="190" r="68" fill="#071422" stroke="#9ae8ff" strokeWidth="3" />
        <circle cx="320" cy="190" r="68" fill={`url(#${core})`} opacity="0.35" />
        <polygon points="320,138 356,208 284,208" fill="#0d2433" stroke="#f2fbff" strokeWidth="5" strokeLinejoin="miter" />
        <polygon className="stark-pulse" points="320,152 342,200 298,200" fill="#8fe7ff" />
      </g>
    </svg>
  );
}
