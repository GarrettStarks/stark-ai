"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const PRESETS = [60, 90, 120];

export function RestClock({ token }: { token: number }) {
  const [remaining, setRemaining] = useState(90);
  const [running, setRunning] = useState(false);
  const [preset, setPreset] = useState(90);
  const endRef = useRef<number | null>(null);
  const seen = useRef(0);

  useEffect(() => {
    if (token !== 0 && token !== seen.current) {
      seen.current = token;
      endRef.current = Date.now() + 90_000;
      setPreset(90);
      setRemaining(90);
      setRunning(true);
    }
  }, [token]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (!endRef.current) return;
      const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setRunning(false);
        endRef.current = null;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(40);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running]);

  const minutes = String(Math.floor(remaining / 60));
  const seconds = String(remaining % 60).padStart(2, "0");
  const urgent = running && remaining <= 10;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-3 border border-cyan/30 bg-[#07111d]/95 px-3 py-3 shadow-[0_-12px_40px_rgba(0,0,0,0.45)]">
        <div className="min-w-[4.6rem] text-center">
          <p className="text-[10px] uppercase tracking-[0.18em] text-silver/50">Rest</p>
          <p className={cn("font-display text-3xl tabular-nums leading-none", urgent ? "text-amber" : "text-cyan")}>
            {minutes}:{seconds}
          </p>
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex gap-1.5">
            {PRESETS.map((secondsPreset) => (
              <button
                key={secondsPreset}
                type="button"
                onClick={() => {
                  setPreset(secondsPreset);
                  setRemaining(secondsPreset);
                  endRef.current = Date.now() + secondsPreset * 1000;
                  setRunning(true);
                }}
                className={cn(
                  "h-10 flex-1 text-sm font-semibold",
                  preset === secondsPreset ? "bg-cyan text-[#041018]" : "bg-white/8 text-silver",
                )}
              >
                {secondsPreset}s
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {running ? (
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  endRef.current = null;
                }}
                className="h-10 flex-1 bg-white/10 text-sm font-semibold text-white"
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                disabled={remaining <= 0}
                onClick={() => {
                  endRef.current = Date.now() + remaining * 1000;
                  setRunning(true);
                }}
                className="h-10 flex-1 bg-white/10 text-sm font-semibold text-white disabled:opacity-40"
              >
                Start
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                endRef.current = null;
                setRemaining(preset);
              }}
              className="h-10 flex-1 bg-white/10 text-sm font-semibold text-white"
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
