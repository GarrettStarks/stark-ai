"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FramedPhoto } from "@/components/closet/ClosetPhoto";
import { listInspoProducts, markClosetWorn, WEARERS, type ClosetItem, type InspoBrief, type InspoProduct, type Wearer } from "@/lib/closet";
import { cn } from "@/lib/cn";
import { chicagoToday } from "@/lib/dates";
import { generateOutfit, inWardrobe, type GeneratedOutfit, type OutfitPiece, type OutfitSlot } from "@/lib/outfits";

const SLOT_LABEL: Record<OutfitSlot, string> = {
  top: "Top",
  bottom: "Bottom",
  dress: "Dress",
  shoes: "Shoes",
  outer: "Outer",
  accessory: "Extra",
};

export function OutfitGenerator({
  items,
  photos,
  inspo,
  inspoError,
  wearer,
  defaultWearer,
  onWorn,
}: {
  items: ClosetItem[];
  photos: Map<string, string>;
  inspo: InspoBrief[] | null;
  inspoError: string | null;
  wearer: Wearer | null;
  defaultWearer: Wearer;
  onWorn: (updates: { id: string; wear_count: number; last_worn_date: string }[]) => void;
}) {
  const [who, setWho] = useState<Wearer>(wearer ?? defaultWearer);
  const [prompt, setPrompt] = useState("");
  const [inspoId, setInspoId] = useState("");
  const [products, setProducts] = useState<Map<string, InspoProduct[]>>(new Map());
  const [seed, setSeed] = useState(1);
  const [outfit, setOutfit] = useState<GeneratedOutfit | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [repeat, setRepeat] = useState<"only" | "swap" | null>(null);
  const [loggedIds, setLoggedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"generate" | "wear" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const outfitRef = useRef<GeneratedOutfit | null>(null);
  const runId = useRef(0);
  outfitRef.current = outfit;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (wearer) setWho(wearer);
  }, [wearer]);

  useEffect(() => {
    runId.current += 1;
    setOutfit(null);
    setReason(null);
    setRepeat(null);
    setLoggedIds(new Set());
    setInspoId("");
    setError(null);
    setBusy(null);
  }, [who]);

  const briefs = (inspo ?? []).filter((brief) => brief.belongs_to === who || brief.belongs_to == null);
  const occasions = occasionsFor(items, who);
  const logged = outfit != null && outfit.pieces.every((piece) => loggedIds.has(piece.item.id));

  async function run(nextSeed: number, another: boolean) {
    const token = ++runId.current;
    const wearerNow = who;
    const promptNow = prompt;
    const inspoNow = inspoId;
    setBusy("generate");
    setError(null);
    setLoggedIds(new Set());
    const selected = briefs.find((brief) => brief.id === inspoNow) ?? null;
    let ups: InspoProduct[] = [];
    if (selected) {
      const cached = products.get(selected.id);
      if (cached) ups = cached;
      else {
        try {
          ups = await listInspoProducts(selected.id);
          if (mounted.current && token === runId.current) setProducts((current) => new Map(current).set(selected.id, ups));
        } catch (err) {
          if (mounted.current && token === runId.current) setError(err instanceof Error ? err.message : "Couldn't read that inspo.");
        }
      }
    }
    if (!mounted.current || token !== runId.current) return;
    const brief = [promptNow, selected?.description, ...ups.filter((product) => product.vote === "up").flatMap((product) => [product.name, product.notes])]
      .filter((value): value is string => Boolean(value && value.trim()))
      .join("\n");
    const result = generateOutfit({ items, wearer: wearerNow, brief, today: chicagoToday(), seed: nextSeed });
    const previous = outfitRef.current?.pieces.map((piece) => piece.item.id).join("\n");
    setSeed(nextSeed);
    if (!result.ok) {
      setOutfit(null);
      setReason(result.reason);
      setRepeat(null);
    } else {
      const nextIds = result.outfit.pieces.map((piece) => piece.item.id).join("\n");
      const same = another && previous === nextIds;
      const swappable = result.outfit.pieces.some((piece) => piece.alternates.length > 0);
      setRepeat(same ? (swappable ? "swap" : "only") : null);
      setOutfit(result.outfit);
      setReason(null);
    }
    if (token === runId.current) setBusy(null);
  }

  function swap(slot: OutfitSlot) {
    const current = outfitRef.current;
    if (!current) return;
    const pieces = current.pieces.map((piece) => {
      if (piece.slot !== slot || piece.alternates.length === 0) return piece;
      const [next, ...rest] = piece.alternates;
      return { ...piece, item: next, alternates: [...rest, piece.item] };
    });
    setOutfit({ ...current, pieces });
    setRepeat(null);
  }

  async function logWear() {
    const current = outfitRef.current;
    if (!current) return;
    const token = runId.current;
    setBusy("wear");
    setError(null);
    const day = chicagoToday();
    const saved: { id: string; wear_count: number; last_worn_date: string }[] = [];
    const done = new Set(loggedIds);
    try {
      for (const piece of current.pieces) {
        if (done.has(piece.item.id)) continue;
        const wear_count = piece.item.wear_count + 1;
        await markClosetWorn(piece.item.id, wear_count, day);
        done.add(piece.item.id);
        saved.push({ id: piece.item.id, wear_count, last_worn_date: day });
      }
    } catch (err) {
      if (mounted.current && token === runId.current) setError(err instanceof Error ? err.message : "Couldn't log that wear.");
    } finally {
      if (saved.length > 0) onWorn(saved);
      if (mounted.current && token === runId.current) {
        if (saved.length > 0) {
          const byId = new Map(saved.map((row) => [row.id, row]));
          setOutfit((latest) =>
            latest
              ? {
                  ...latest,
                  pieces: latest.pieces.map((piece) => {
                    const next = byId.get(piece.item.id);
                    return next ? { ...piece, item: { ...piece.item, wear_count: next.wear_count, last_worn_date: next.last_worn_date } } : piece;
                  }),
                }
              : latest,
          );
          setLoggedIds(done);
        }
        setBusy(null);
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(1, false);
        }}
        className="flex flex-col gap-4"
      >
        {wearer ? null : (
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.14em] text-ink/45">For</p>
            <div className="grid grid-cols-2 gap-2">
              {WEARERS.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={who === name}
                  disabled={busy !== null}
                  onClick={() => setWho(name)}
                  className={cn(
                    "h-11 rounded-full border text-sm disabled:opacity-40",
                    who === name ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Dressing for</span>
          <input
            value={prompt}
            maxLength={120}
            list="outfit-occasions"
            placeholder="Office, dinner, rain"
            disabled={busy !== null}
            onChange={(event) => setPrompt(event.target.value)}
            className={cn("h-10 w-full rounded-full border bg-white px-3 text-sm text-ink", prompt.trim() ? "border-gold" : "border-line")}
          />
          <datalist id="outfit-occasions">
            {occasions.map((occasion) => (
              <option key={occasion} value={occasion} />
            ))}
          </datalist>
        </label>
        {briefs.length > 0 ? (
          <label className="block min-w-0">
            <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Inspo</span>
            <span className="relative block">
              <select
                value={briefs.some((brief) => brief.id === inspoId) ? inspoId : ""}
                disabled={busy !== null}
                onChange={(event) => setInspoId(event.target.value)}
                className={cn(
                  "h-10 w-full appearance-none truncate rounded-full border bg-white pr-8 pl-3 text-sm text-ink",
                  inspoId ? "border-gold" : "border-line",
                )}
              >
                <option value="">None</option>
                {briefs.map((brief) => (
                  <option key={brief.id} value={brief.id}>
                    {inspoLabel(brief.description)}
                  </option>
                ))}
              </select>
              <Chevron />
            </span>
          </label>
        ) : null}
        <button
          type="submit"
          disabled={busy !== null}
          className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
        >
          {busy === "generate" ? "Generating…" : "Generate"}
        </button>
      </form>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {inspoError && briefs.length === 0 ? <p className="text-sm text-alert">{inspoError}</p> : null}
      {reason ? <p className="text-sm text-ink/70">{reason}</p> : null}
      {outfit ? (
        <div className="flex flex-col gap-4">
          <p aria-live="polite" className="text-sm leading-relaxed text-ink/70">
            {outfit.note}
            {repeat === "only" ? " That's the only combination from these pieces." : ""}
            {repeat === "swap" ? " Same pieces. Swap one if you want a change." : ""}
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {outfit.pieces.map((piece) => (
              <PieceRow key={piece.slot} piece={piece} photo={photos.get(piece.item.id)} locked={logged || busy !== null} onSwap={() => swap(piece.slot)} />
            ))}
          </ul>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void run(seed + 1, true)}
              className="h-11 flex-1 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
            >
              Another
            </button>
            <button
              type="button"
              disabled={busy !== null || logged}
              onClick={() => void logWear()}
              className="h-11 flex-1 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
            >
              {logged ? "Logged" : busy === "wear" ? "Logging…" : "Log wear"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PieceRow({ piece, photo, locked, onSwap }: { piece: OutfitPiece; photo: string | undefined; locked: boolean; onSwap: () => void }) {
  const canSwap = piece.alternates.length > 0 && !locked;
  return (
    <li className="flex items-center gap-3 py-3">
      <Link href={`/closet/${piece.item.bundle_parent_id ?? piece.item.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
          <FramedPhoto src={photo} crop={piece.item.photo_crop} />
        </span>
        <span className="min-w-0">
          <span className="block text-xs uppercase tracking-[0.14em] text-ink/45">{SLOT_LABEL[piece.slot]}</span>
          <span className="block truncate text-sm text-ink">
            {piece.item.name}
            {piece.item.quantity > 1 ? <span className="text-ink/45"> × {piece.item.quantity}</span> : null}
          </span>
          <span className="block truncate text-xs text-ink/50">{pieceMeta(piece.item)}</span>
        </span>
      </Link>
      {canSwap ? (
        <button type="button" aria-label={`Swap ${piece.item.name}`} onClick={onSwap} className="shrink-0 text-sm text-gold-ink">
          Swap
        </button>
      ) : null}
    </li>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink/45" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function occasionsFor(items: ClosetItem[], wearer: Wearer): string[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    const occasion = item.occasion?.trim();
    if (!occasion || item.belongs_to !== wearer || !inWardrobe(item) || item.gift_hidden) continue;
    const key = occasion.toLowerCase();
    if (!seen.has(key)) seen.set(key, occasion);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

function inspoLabel(value: string): string {
  const line = value.split("\n")[0]?.trim() || "Brief";
  return line.length > 72 ? `${line.slice(0, 69)}…` : line;
}

function pieceMeta(item: ClosetItem): string {
  const wears = item.wear_count <= 0 ? "Not worn yet" : item.wear_count === 1 ? "Worn once" : `Worn ${item.wear_count} times`;
  return [item.color, item.brand, wears].filter(Boolean).join(" · ");
}
