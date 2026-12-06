"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { saveClosetPhoto, WEARERS, type Wearer } from "@/lib/closet";
import { prepareClosetPhoto } from "@/lib/cutout";
import { cn } from "@/lib/cn";

export function ClosetCapture({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const { profile } = useAuth();
  const first = profile.displayName.trim().split(/\s+/)[0];
  const [wearer, setWearer] = useState<Wearer>(first === "Crystal" ? "Crystal" : "Garrett");
  const [phase, setPhase] = useState<"idle" | "working" | "ready">("idle");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const originalRef = useRef<Blob | null>(null);
  const cutoutRef = useRef<Blob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPhase("working");
    setStatus("Removing the background. The first photo can take a moment.");
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    originalRef.current = null;
    cutoutRef.current = null;
    try {
      const prepared = await prepareClosetPhoto(file, setStatus);
      originalRef.current = prepared.original;
      cutoutRef.current = prepared.cutout;
      setPreview(URL.createObjectURL(prepared.cutout));
      setPhase("ready");
      setStatus(null);
    } catch (err) {
      setPhase("idle");
      setStatus(null);
      setError(err instanceof Error ? err.message : "Couldn't prepare that photo.");
    }
  }

  async function save() {
    if (!profile.id || !originalRef.current || !cutoutRef.current) return;
    setPhase("working");
    setError(null);
    setStatus("Saving…");
    try {
      const id = await saveClosetPhoto({
        wearer,
        userId: profile.id,
        original: originalRef.current,
        cutout: cutoutRef.current,
      });
      router.push(`/closet/${id}`);
      router.refresh();
    } catch (err) {
      setPhase("ready");
      setStatus(null);
      setError(err instanceof Error ? err.message : "Couldn't save that item.");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <button type="button" onClick={onCancel} className="self-start text-sm text-gold-ink">
        Back
      </button>
      <h1 className="font-display text-3xl text-ink">Add item</h1>
      <p className="text-sm leading-relaxed text-ink/60">
        Take a photo of one item. The background is removed and the piece is placed on white. Other details can be filled in later.
      </p>
      <div>
        <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-ink/50">Whose item</p>
        <div className="grid grid-cols-2 gap-2">
          {WEARERS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setWearer(name)}
              className={cn(
                "h-12 rounded-full border text-sm",
                wearer === name ? "border-gold bg-gold text-white" : "border-line bg-sand text-ink",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void onFile(file);
        }}
      />
      <button
        type="button"
        disabled={phase === "working"}
        onClick={() => inputRef.current?.click()}
        className="h-12 rounded-full border border-gold text-sm font-semibold tracking-[0.14em] text-gold-ink uppercase disabled:opacity-40"
      >
        {preview ? "Retake photo" : "Take photo"}
      </button>
      {status ? <p className="text-sm text-ink/70">{status}</p> : null}
      {error ? (
        <p className="text-sm text-alert" role="alert">
          {error}
        </p>
      ) : null}
      {preview ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <img src={preview} alt="Item on a white background" className="aspect-square w-full object-contain" />
        </div>
      ) : null}
      <button
        type="button"
        disabled={phase !== "ready" || !profile.id}
        onClick={() => void save()}
        className="h-14 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
      >
        Save item
      </button>
    </div>
  );
}
