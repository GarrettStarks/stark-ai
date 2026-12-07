"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { clampCrop, type PhotoCrop } from "@/lib/photo-crop";

type Handle = "nw" | "ne" | "sw" | "se";
type Point = { x: number; y: number };
type Fit = { left: number; top: number; width: number; height: number };
type Drag = { pointerId: number; handle: Handle | "move"; origin: PhotoCrop; start: Point };

const HANDLES: { id: Handle; label: string; left: string; top: string; cursor: string }[] = [
  { id: "nw", label: "Resize from top left", left: "0%", top: "0%", cursor: "nwse-resize" },
  { id: "ne", label: "Resize from top right", left: "100%", top: "0%", cursor: "nesw-resize" },
  { id: "sw", label: "Resize from bottom left", left: "0%", top: "100%", cursor: "nesw-resize" },
  { id: "se", label: "Resize from bottom right", left: "100%", top: "100%", cursor: "nwse-resize" },
];

export function FramedPhoto({ src, crop }: { src: string | undefined; crop?: PhotoCrop | null }) {
  if (!src) return <span className="text-xs text-ink/35">No photo</span>;
  if (!crop) return <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />;
  const aspect = crop.width / crop.height;
  return (
    <div className="flex h-full w-full items-center justify-center [container-type:size]">
      <div
        className="relative overflow-hidden"
        style={{
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          height: `min(100cqh, calc(100cqw / ${aspect}))`,
        }}
      >
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="absolute max-w-none select-none"
          style={{
            width: `${100 / crop.width}%`,
            height: `${100 / crop.height}%`,
            left: `${(-crop.x / crop.width) * 100}%`,
            top: `${(-crop.y / crop.height) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}

export function PhotoCropper({ src, crop, onChange }: { src: string; crop: PhotoCrop; onChange: (crop: PhotoCrop) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const cropRef = useRef(crop);
  const fitRef = useRef<Fit | null>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  cropRef.current = crop;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const rect = stage.getBoundingClientRect();
      setStageSize({ width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setNatural(null);
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setNatural({ width: image.naturalWidth, height: image.naturalHeight });
    }
  }, [src]);

  const fit = fitted(stageSize.width, stageSize.height, natural?.width ?? 0, natural?.height ?? 0);
  fitRef.current = fit;

  function begin(event: ReactPointerEvent, handle: Handle | "move") {
    const stage = stageRef.current;
    const frame = fitRef.current;
    if (!stage || !frame) return;
    event.stopPropagation();
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      handle,
      origin: cropRef.current,
      start: toImage(event.clientX, event.clientY, stage.getBoundingClientRect(), frame),
    };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // The pointer can already be gone. Moves still update while they land on the frame.
    }
  }

  function move(event: ReactPointerEvent) {
    const drag = dragRef.current;
    const stage = stageRef.current;
    const frame = fitRef.current;
    if (!drag || !stage || !frame || drag.pointerId !== event.pointerId) return;
    const point = toImage(event.clientX, event.clientY, stage.getBoundingClientRect(), frame);
    const next = drag.handle === "move" ? moved(drag.origin, drag.start, point) : resized(drag.origin, drag.handle, point);
    onChange(next);
  }

  function end(event: ReactPointerEvent) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }

  const opening = fit
    ? {
        left: fit.left + crop.x * fit.width,
        top: fit.top + crop.y * fit.height,
        width: crop.width * fit.width,
        height: crop.height * fit.height,
      }
    : null;

  return (
    <div
      ref={stageRef}
      className="relative h-full w-full touch-none select-none"
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <img
        ref={imageRef}
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalWidth > 0) setNatural({ width: image.naturalWidth, height: image.naturalHeight });
        }}
        className={fit ? "pointer-events-none absolute max-w-none" : "h-full w-full object-contain"}
        style={fit ? { left: fit.left, top: fit.top, width: fit.width, height: fit.height } : undefined}
      />
      {fit && opening ? (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 bg-ink/45" style={{ height: opening.top }} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-ink/45" style={{ top: opening.top + opening.height }} />
          <div className="pointer-events-none absolute bg-ink/45" style={{ left: 0, top: opening.top, width: opening.left, height: opening.height }} />
          <div
            className="pointer-events-none absolute bg-ink/45"
            style={{ left: opening.left + opening.width, top: opening.top, right: 0, height: opening.height }}
          />
          <div
            role="group"
            aria-label="Crop frame"
            className="absolute z-10 cursor-move border border-white"
            style={opening}
            onPointerDown={(event) => begin(event, "move")}
          >
            <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/45" />
            <div className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/45" />
            <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/45" />
            <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/45" />
            {HANDLES.map((handle) => (
              <button
                key={handle.id}
                type="button"
                aria-label={handle.label}
                className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                style={{ left: handle.left, top: handle.top, cursor: handle.cursor }}
                onPointerDown={(event) => begin(event, handle.id)}
              >
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-gold shadow-sm" />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function fitted(stageW: number, stageH: number, imageW: number, imageH: number): Fit | null {
  if (stageW <= 0 || stageH <= 0 || imageW <= 0 || imageH <= 0) return null;
  const scale = Math.min(stageW / imageW, stageH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return { left: (stageW - width) / 2, top: (stageH - height) / 2, width, height };
}

function toImage(clientX: number, clientY: number, stage: DOMRect, fit: Fit): Point {
  return {
    x: (clientX - stage.left - fit.left) / fit.width,
    y: (clientY - stage.top - fit.top) / fit.height,
  };
}

function moved(origin: PhotoCrop, start: Point, point: Point): PhotoCrop {
  return clampCrop({
    x: origin.x + (point.x - start.x),
    y: origin.y + (point.y - start.y),
    width: origin.width,
    height: origin.height,
  });
}

const MIN = 0.08;

function resized(origin: PhotoCrop, handle: Handle, point: Point): PhotoCrop {
  let left = origin.x;
  let top = origin.y;
  let right = origin.x + origin.width;
  let bottom = origin.y + origin.height;
  if (handle === "nw" || handle === "sw") left = Math.min(Math.max(point.x, 0), right - MIN);
  if (handle === "ne" || handle === "se") right = Math.max(Math.min(point.x, 1), left + MIN);
  if (handle === "nw" || handle === "ne") top = Math.min(Math.max(point.y, 0), bottom - MIN);
  if (handle === "sw" || handle === "se") bottom = Math.max(Math.min(point.y, 1), top + MIN);
  return clampCrop({ x: left, y: top, width: right - left, height: bottom - top });
}
