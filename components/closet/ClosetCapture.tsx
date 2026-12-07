"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { WEARERS, type Wearer } from "@/lib/closet";
import { cn } from "@/lib/cn";

export function ClosetCapture({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const { profile } = useAuth();
  const first = profile.displayName.trim().split(/\s+/)[0];
  const [wearer, setWearer] = useState<Wearer>(first === "Crystal" ? "Crystal" : "Garrett");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const photoRef = useRef<Blob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    photoRef.current = null;
    try {
      const jpeg = await toJpeg(file);
      photoRef.current = jpeg;
      setPreview(URL.createObjectURL(jpeg));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that photo.");
    }
  }

  async function add() {
    if (!photoRef.current) return;
    setSaving(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("wearer", wearer);
      body.set("photo", photoRef.current, "original.jpg");
      const response = await fetch("/api/closet", { method: "POST", body });
      const payload = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !payload.id) throw new Error(payload.error || "Couldn't save that item.");
      router.push(`/closet/${payload.id}`);
      router.refresh();
    } catch (err) {
      setSaving(false);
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
        Take a photo of one item. It is saved right away, then matched to a product online.
      </p>
      <div>
        <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-ink/50">Whose item</p>
        <div className="grid grid-cols-2 gap-2">
          {WEARERS.map((name) => (
            <button
              key={name}
              type="button"
              disabled={saving}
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
        disabled={saving}
        onClick={() => inputRef.current?.click()}
        className="h-12 rounded-full border border-gold text-sm font-semibold tracking-[0.14em] text-gold-ink uppercase disabled:opacity-40"
      >
        {preview ? "Retake photo" : "Take photo"}
      </button>
      {error ? (
        <p className="text-sm text-alert" role="alert">
          {error}
        </p>
      ) : null}
      {preview ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <img src={preview} alt="Photo of the item" className="aspect-square w-full object-contain" />
        </div>
      ) : null}
      <button
        type="button"
        disabled={!preview || saving || !profile.id}
        onClick={() => void add()}
        className="h-14 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
      >
        {saving ? "Saving…" : "Add item"}
      </button>
    </div>
  );
}

async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't read that photo.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Couldn't read that photo.");
  return blob;
}
