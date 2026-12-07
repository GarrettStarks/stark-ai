"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClosetManualForm } from "@/components/closet/ClosetManualForm";
import { FramedPhoto, PhotoCropper } from "@/components/closet/ClosetPhoto";
import { ClosetProductPicker } from "@/components/closet/ClosetProductPicker";
import { detachFromBundle, getClosetItem, listBundlePieces, resolvePhotoMap, savePhotoCrop, setClosetStatus, shipmentLink, type ClosetItem } from "@/lib/closet";
import { cn } from "@/lib/cn";
import { cropToStore, type PhotoCrop } from "@/lib/photo-crop";

const FIELDS: { key: keyof ClosetItem; label: string }[] = [
  { key: "brand", label: "Brand" },
  { key: "category", label: "Category" },
  { key: "subcategory", label: "Type" },
  { key: "color", label: "Color" },
  { key: "material", label: "Material" },
  { key: "hardware_color", label: "Hardware" },
  { key: "size_label", label: "Size" },
  { key: "size_brand", label: "Size brand" },
  { key: "style_id", label: "Style" },
  { key: "retailer", label: "Retailer" },
  { key: "order_number", label: "Order" },
  { key: "purchase_date", label: "Purchased" },
  { key: "purchased_by", label: "Purchased by" },
  { key: "occasion", label: "Occasion" },
  { key: "return_by", label: "Return by" },
  { key: "warranty_info", label: "Warranty" },
  { key: "storage_location", label: "Stored" },
  { key: "last_worn_date", label: "Last worn" },
  { key: "care_notes", label: "Care" },
  { key: "notes", label: "Notes" },
];

export function ClosetDetail({ id }: { id: string }) {
  const router = useRouter();
  const [item, setItem] = useState<ClosetItem | null>(null);
  const [pieces, setPieces] = useState<ClosetItem[]>([]);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [pieceError, setPieceError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [setOpen, setSetOpen] = useState(false);
  const [deciding, setDeciding] = useState<"owned" | "returned" | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [draft, setDraft] = useState<PhotoCrop>({ x: 0, y: 0, width: 1, height: 1 });
  const [cropBusy, setCropBusy] = useState<"save" | "revert" | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);
  const kicked = useRef<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setItem(null);
    setPieces([]);
    setActiveId(null);
    setSetOpen(false);
    setMissing(false);
    setError(null);
    setEntering(false);
    setCropping(false);
    setCropError(null);
    setCropBusy(null);
    getClosetItem(id)
      .then(async (next) => {
        if (cancel) return;
        if (!next) {
          setMissing(true);
          return;
        }
        if (next.bundle_parent_id) {
          router.replace(`/closet/${next.bundle_parent_id}`);
          return;
        }
        const nextPieces = await listBundlePieces(next.id);
        if (cancel) return;
        setItem(next);
        setPieces(nextPieces);
        setActiveId(next.id);
        setPhotos(await resolvePhotoMap([next, ...nextPieces]));
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load that item.");
      });
    return () => {
      cancel = true;
    };
  }, [id, router]);

  useEffect(() => {
    if (item?.lookup_status !== "processing") return;
    const timer = window.setInterval(() => {
      void refreshItem();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [id, item?.lookup_status]);

  useEffect(() => {
    setCropping(false);
    setCropError(null);
  }, [activeId]);

  useEffect(() => {
    if (!item || item.lookup_status !== "processing") return;
    const started = item.lookup_started_at ? Date.parse(item.lookup_started_at) : 0;
    const stale = !started || Date.now() - started > 2 * 60 * 1000;
    const key = `${item.id}:${item.lookup_started_at ?? ""}`;
    if (!stale || kicked.current === key) return;
    kicked.current = key;
    void fetch(`/api/closet/${item.id}/lookup`, { method: "POST" });
  }, [item]);

  async function refreshItem() {
    try {
      const next = await getClosetItem(id);
      if (!next || next.bundle_parent_id) return;
      const nextPieces = await listBundlePieces(next.id);
      setItem(next);
      setPieces(nextPieces);
      setPhotos(await resolvePhotoMap([next, ...nextPieces]));
    } catch {
      // The next poll tries again.
    }
  }

  async function retryLookup() {
    if (!item) return;
    setRetrying(true);
    setDecisionError(null);
    try {
      const response = await fetch(`/api/closet/${item.id}/lookup`, { method: "POST" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Couldn't try that search again.");
      setItem({ ...item, lookup_status: "processing", lookup_started_at: null, status: "processing" });
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : "Couldn't try that search again.");
    } finally {
      setRetrying(false);
    }
  }

  async function decide(status: "owned" | "returned") {
    if (!item) return;
    const waiting = [item, ...pieces].filter((member) => member.status === "ordered" || member.status === "shipped");
    if (waiting.length === 0) return;
    setDeciding(status);
    setDecisionError(null);
    try {
      await setClosetStatus(waiting.map((member) => member.id), status);
      const moved = new Set(waiting.map((member) => member.id));
      if (moved.has(item.id)) setItem({ ...item, status });
      setPieces((current) => current.map((piece) => (moved.has(piece.id) ? { ...piece, status } : piece)));
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : "Couldn't update that item.");
    } finally {
      setDeciding(null);
    }
  }

  function writeCrop(targetId: string, crop: PhotoCrop | null) {
    setItem((current) => (current && current.id === targetId ? { ...current, photo_crop: crop } : current));
    setPieces((current) => current.map((piece) => (piece.id === targetId ? { ...piece, photo_crop: crop } : piece)));
  }

  function startCrop() {
    if (!item || !activeId) return;
    const member = [item, ...pieces].find((row) => row.id === activeId) ?? item;
    setDraft(member.photo_crop ?? { x: 0, y: 0, width: 1, height: 1 });
    setCropError(null);
    setCropping(true);
  }

  function cancelCrop() {
    setCropping(false);
    setCropError(null);
  }

  async function saveCrop() {
    if (!activeId) return;
    setCropBusy("save");
    setCropError(null);
    const next = cropToStore(draft);
    try {
      await savePhotoCrop(activeId, next);
      writeCrop(activeId, next);
      setCropping(false);
    } catch (err) {
      setCropError(err instanceof Error ? err.message : "Couldn't save that crop.");
    } finally {
      setCropBusy(null);
    }
  }

  async function revertCrop() {
    if (!activeId) return;
    setCropBusy("revert");
    setCropError(null);
    try {
      await savePhotoCrop(activeId, null);
      writeCrop(activeId, null);
      setCropping(false);
    } catch (err) {
      setCropError(err instanceof Error ? err.message : "Couldn't restore that photo.");
    } finally {
      setCropBusy(null);
    }
  }

  async function removePiece(childId: string) {
    setRemovingId(childId);
    setPieceError(null);
    try {
      await detachFromBundle(childId);
      setPieces((current) => current.filter((piece) => piece.id !== childId));
    } catch (err) {
      setPieceError(err instanceof Error ? err.message : "Couldn't remove that piece.");
    } finally {
      setRemovingId(null);
    }
  }

  if (error) return <p className="px-4 py-8 text-sm text-alert">{error}</p>;
  if (missing) {
    return (
      <div className="px-4 py-8">
        <p className="text-sm text-ink/70">That item is not in the closet.</p>
        <Link href="/closet" className="mt-4 inline-flex text-sm text-gold-ink">
          Back to closet
        </Link>
      </div>
    );
  }
  if (!item) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;

  const rows = FIELDS.flatMap((field) => {
    const value = item[field.key];
    if (typeof value !== "string" || !value) return [];
    return [{ label: field.label, value }];
  });
  if (item.price_paid != null) rows.push({ label: "Cost", value: money(item.price_paid, item.currency) });
  if (item.retail_value != null) rows.push({ label: "Est Value", value: money(item.retail_value, item.currency) });
  if (item.wear_count > 0) rows.push({ label: "Wears", value: String(item.wear_count) });
  if (item.tags.length > 0) rows.push({ label: "Tags", value: item.tags.join(", ") });
  const waiting = item.name === "New item" && !item.category;
  const family = [item, ...pieces];
  const active = family.find((member) => member.id === activeId) ?? item;
  const others = family.filter((member) => member.id !== active.id);
  const colors = [...new Set(family.map((member) => member.color).filter((color): color is string => Boolean(color)))];
  const arriving = family.some((member) => member.status === "ordered" || member.status === "shipped");
  const shipment = shipmentLink(item.notes) ?? pieces.map((piece) => shipmentLink(piece.notes)).find((link) => link) ?? null;
  const lookup =
    item.lookup_status === "processing"
      ? "Processing"
      : item.lookup_status === "not_found"
        ? "Couldn't find this"
        : item.lookup_status === "failed"
          ? "Search failed"
          : null;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <Link href="/closet" className="self-start text-sm text-gold-ink">
        Closet
      </Link>
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
        {cropping && photos.get(active.id) ? (
          <PhotoCropper src={photos.get(active.id) as string} crop={draft} onChange={setDraft} />
        ) : (
          <FramedPhoto src={photos.get(active.id)} crop={active.photo_crop} />
        )}
        {!cropping && photos.get(active.id) ? (
          <div className="absolute inset-x-3 bottom-3 z-10 flex justify-end gap-2">
            {active.photo_crop ? (
              <button
                type="button"
                disabled={cropBusy !== null}
                onClick={() => void revertCrop()}
                className="h-9 rounded-full border border-line bg-white px-3.5 text-xs font-semibold tracking-[0.14em] text-ink uppercase shadow-sm disabled:opacity-40"
              >
                {cropBusy === "revert" ? "Restoring…" : "Original"}
              </button>
            ) : null}
            <button
              type="button"
              disabled={cropBusy !== null}
              onClick={startCrop}
              className="h-9 rounded-full bg-gold px-3.5 text-xs font-semibold tracking-[0.14em] text-white uppercase shadow-sm disabled:opacity-40"
            >
              Crop
            </button>
          </div>
        ) : null}
      </div>
      {cropping ? (
        <>
          <p className="text-sm text-ink/55">Drag the frame. Corners resize it.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={cropBusy !== null}
              onClick={cancelCrop}
              className="h-12 flex-1 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={cropBusy !== null}
              onClick={() => void saveCrop()}
              className="h-12 flex-1 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
            >
              {cropBusy === "save" ? "Saving…" : "Done"}
            </button>
          </div>
        </>
      ) : null}
      {cropError ? <p className="text-sm text-alert">{cropError}</p> : null}
      {others.length > 0 ? (
        <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {others.map((member) => (
            <li key={member.id} className="w-16 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCropping(false);
                  setCropError(null);
                  setActiveId(member.id);
                }}
                aria-label={[member.color, member.name].filter(Boolean).join(", ")}
                className="block w-full"
              >
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                  <FramedPhoto src={photos.get(member.id)} crop={member.photo_crop} />
                </div>
                <p className="mt-1 truncate text-center text-[11px] text-ink/55">{member.color ?? member.name}</p>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div>
        <h1 className="font-display text-3xl text-ink">{item.name}</h1>
        <p className="mt-1 text-sm text-ink/55">
          {item.belongs_to} · {lookup ?? item.status}
          {item.gift_hidden ? <span className="text-alert"> · Hidden</span> : null}
        </p>
      </div>
      {item.lookup_status === "processing" ? (
        <p className="text-sm text-ink/70">Looking for this product online.</p>
      ) : null}
      {item.lookup_status === "not_found" && !entering ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink/70">Could not find this product online.</p>
          <button
            type="button"
            disabled={retrying}
            onClick={() => void retryLookup()}
            className="h-12 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {retrying ? "Trying…" : "Try again"}
          </button>
          <button
            type="button"
            onClick={() => setEntering(true)}
            className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase"
          >
            Enter details
          </button>
        </div>
      ) : null}
      {item.lookup_status === "not_found" && entering ? (
        <ClosetManualForm
          id={item.id}
          onSaved={() => {
            setEntering(false);
            void refreshItem();
          }}
        />
      ) : null}
      {item.lookup_status === "failed" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink/70">The search could not run.</p>
          <button
            type="button"
            disabled={retrying}
            onClick={() => void retryLookup()}
            className="h-12 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {retrying ? "Trying…" : "Try again"}
          </button>
        </div>
      ) : null}
      {arriving ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={deciding !== null}
            onClick={() => void decide("owned")}
            className="h-12 flex-1 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
          >
            {deciding === "owned" ? "Keeping…" : "Keep"}
          </button>
          <button
            type="button"
            disabled={deciding !== null}
            onClick={() => void decide("returned")}
            className="h-12 flex-1 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {deciding === "returned" ? "Returning…" : "Return"}
          </button>
        </div>
      ) : null}
      {arriving && shipment ? (
        <a
          href={shipment.href}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase"
        >
          Track Shipment
        </a>
      ) : null}
      {decisionError ? <p className="text-sm text-alert">{decisionError}</p> : null}
      {item.lookup_status !== "processing" && !entering ? (
        <ClosetProductPicker id={item.id} seed={item.brand ?? ""} onSaved={() => void refreshItem()} />
      ) : null}
      {pieces.length > 0 && colors.length > 0 ? <p className="text-sm text-ink/70">{colors.join(", ")}</p> : null}
      {waiting && !lookup ? <p className="text-sm leading-relaxed text-ink/60">Details will be added after the photo is reviewed.</p> : null}
      {pieces.length > 0 ? (
        <section>
          <button
            type="button"
            aria-expanded={setOpen}
            onClick={() => setSetOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 py-1"
          >
            <span className="text-xs uppercase tracking-[0.14em] text-ink/45">In this set</span>
            <span className="flex items-center gap-2 text-xs text-ink/45">
              {pieces.length}
              <svg
                viewBox="0 0 24 24"
                className={cn("h-4 w-4 transition-transform", setOpen && "rotate-180")}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
          {setOpen ? (
            <>
              {pieceError ? <p className="mt-2 text-sm text-alert">{pieceError}</p> : null}
              <ul className="mt-1 divide-y divide-line border-b border-line">
                {pieces.map((piece) => (
                  <li key={piece.id} className="flex items-center gap-3 py-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                      <FramedPhoto src={photos.get(piece.id)} crop={piece.photo_crop} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink">{piece.name}</p>
                      <p className="truncate text-xs text-ink/50">
                        {[piece.color, piece.subcategory ?? piece.category].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={removingId === piece.id}
                      onClick={() => void removePiece(piece.id)}
                      className="text-sm text-gold-ink disabled:opacity-40"
                    >
                      {removingId === piece.id ? "Removing…" : "Remove"}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      {item.product_url ? (
        <a href={item.product_url} className="text-sm text-gold-ink" target="_blank" rel="noreferrer">
          Product page
        </a>
      ) : null}
      {rows.length > 0 ? (
        <dl className="divide-y divide-line border-y border-line">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-xs uppercase tracking-[0.14em] text-ink/45">{row.label}</dt>
              <dd className="text-right text-sm text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function money(value: number, currency: string | null) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency ?? "USD" }).format(value);
  } catch {
    return `${currency ?? "USD"} ${value.toFixed(2)}`;
  }
}
