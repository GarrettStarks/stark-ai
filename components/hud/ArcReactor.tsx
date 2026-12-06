"use client";

import { cn } from "@/lib/cn";

export function ArcReactor({ className, caption = true }: { className?: string; caption?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <svg viewBox="0 0 64 64" className={caption ? "h-16 w-16" : "h-20 w-20"} aria-hidden>
        <path d="M32 4 L56 32 L32 60 L8 32 Z" fill="none" stroke="#c6a046" strokeWidth="2.4" />
        <path d="M32 16 L46 32 L32 48 L18 32 Z" fill="none" stroke="#c6a046" strokeWidth="1.6" />
      </svg>
      {caption ? (
        <>
          <p className="mt-3 font-display text-4xl tracking-[0.08em] text-ink">STARK</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.32em] text-ink/45">Personal</p>
        </>
      ) : (
        <span className="sr-only">STARK</span>
      )}
    </div>
  );
}
