"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { StarkViewer } from "@/components/assets/StarkViewer";
import { cn } from "@/lib/cn";

const HOME_AZ = -54;
const HOME_EL = 9;
const HOME_ZOOM = 0.66;
const HOME_PAN_Y = 2.6;
const ORBIT_DEGREES = 180;

function orbitAz(progress: number) {
  return HOME_AZ + Math.max(0, Math.min(1, progress)) * ORBIT_DEGREES;
}

export function StarkFlexplorerHome({
  firstName,
  status,
  statusTone,
  linked,
  fuel,
  training,
}: {
  firstName: string;
  status?: string;
  statusTone?: "ok" | "live" | "warn";
  linked?: boolean;
  fuel?: ReactNode;
  training?: ReactNode;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let current = 0;
    let running = false;

    const send = (progress: number) => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "stark-orbit", az: orbitAz(progress), el: HOME_EL, z: HOME_ZOOM, y: HOME_PAN_Y },
        window.location.origin,
      );
    };

    const tick = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const target = reduce ? 0 : Math.max(0, Math.min(1, window.scrollY / max));
      current += (target - current) * 0.16;
      if (Math.abs(target - current) < 0.001) current = target;
      send(current);
      frame = window.requestAnimationFrame(tick);
    };

    const start = () => {
      send(0);
      if (reduce || running) return;
      running = true;
      frame = window.requestAnimationFrame(tick);
    };

    const iframe = iframeRef.current;
    iframe?.addEventListener("load", start);
    start();
    return () => {
      iframe?.removeEventListener("load", start);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="relative min-h-[220dvh]">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#9eb8c4] lg:left-[12.5rem]">
        <StarkViewer iframeRef={iframeRef} background initialView="exterior" height="100%" />
      </div>

      <div className="relative z-10 min-h-[220dvh]" aria-hidden />

      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 px-4 pt-7 lg:left-[12.5rem] lg:px-8 lg:pt-10">
        <header className="text-center text-white drop-shadow-[0_1px_12px_rgba(13,28,36,0.45)]">
          <p className="font-display text-3xl tracking-[0.08em]">STARK</p>
          {firstName ? <p className="mt-1 text-base">Hi there, {firstName}</p> : null}
          {status ? (
            <p
              className={cn(
                "mt-2 text-[11px] tracking-[0.22em]",
                statusTone === "warn" ? "text-amber-100" : "text-white",
              )}
            >
              <span aria-hidden className="mr-2 inline-block h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-current" />
              {status}
            </p>
          ) : null}
          {linked === false ? <p className="mt-2 text-[10px] tracking-[0.16em] text-white/80">Sample data · saving is off</p> : null}
        </header>
      </div>

      {fuel ? (
        <div className="pointer-events-none fixed inset-x-0 top-[8.85rem] z-10 px-3 lg:left-[13.25rem] lg:right-auto lg:top-[max(7.25rem,28dvh)] lg:w-auto lg:px-0">
          <div className="pointer-events-auto">{fuel}</div>
        </div>
      ) : null}

      {training ? (
        <div className="pointer-events-none fixed right-3 bottom-[calc(var(--dock-height)+0.65rem)] z-10 lg:right-5 lg:bottom-5">
          <div className="pointer-events-auto">{training}</div>
        </div>
      ) : null}
    </div>
  );
}
