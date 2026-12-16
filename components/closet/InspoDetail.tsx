"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FramedPhoto } from "@/components/closet/ClosetPhoto";
import {
  addInspoFile,
  addInspoLink,
  addInspoToWishlist,
  getInspo,
  listInspoFiles,
  listInspoLinks,
  listInspoProducts,
  removeInspoFile,
  removeInspoLink,
  saveInspoDescription,
  saveInspoTitle,
  saveInspoVoteNote,
  saveInspoWearer,
  setInspoVote,
  WEARERS,
  type InspoBrief,
  type InspoFile,
  type InspoLink,
  type InspoProduct,
  type InspoVote,
  type Wearer,
} from "@/lib/closet";
import { cn } from "@/lib/cn";

const PERSON_KEY = "closet-person";

export function InspoDetail({ id }: { id: string }) {
  const { profile } = useAuth();
  const [brief, setBrief] = useState<InspoBrief | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<InspoFile[]>([]);
  const [links, setLinks] = useState<InspoLink[]>([]);
  const [products, setProducts] = useState<InspoProduct[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [saving, setSaving] = useState<"title" | "description" | "photo" | "link" | "person" | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancel = false;
    setBrief(null);
    setMissing(false);
    setError(null);
    setOpenId(null);
    Promise.all([getInspo(id), listInspoFiles(id), listInspoLinks(id), listInspoProducts(id)])
      .then(([next, nextFiles, nextLinks, nextProducts]) => {
        if (cancel) return;
        if (!next) {
          setMissing(true);
          return;
        }
        setBrief(next);
        setTitle(next.title);
        setDescription(next.description);
        setFiles(nextFiles);
        setLinks(nextLinks);
        setProducts(nextProducts);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load that brief.");
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  async function commitTitle(value: string) {
    if (!brief) return;
    const next = value.trim();
    if (next === brief.title) {
      setTitle(next);
      return;
    }
    setSaving("title");
    setError(null);
    try {
      await saveInspoTitle(brief.id, next);
      setBrief((current) => (current ? { ...current, title: next } : current));
      setTitle(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that title.");
    } finally {
      setSaving((current) => (current === "title" ? null : current));
    }
  }

  async function commitDescription(value: string) {
    if (!brief) return;
    const next = value.trim();
    if (next === brief.description) {
      setDescription(next);
      return;
    }
    setSaving("description");
    setError(null);
    try {
      await saveInspoDescription(brief.id, next);
      setBrief((current) => (current ? { ...current, description: next } : current));
      setDescription(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that description.");
    } finally {
      setSaving((current) => (current === "description" ? null : current));
    }
  }

  async function commitWearer(next: Wearer) {
    if (!brief || next === brief.belongs_to) return;
    setSaving("person");
    setError(null);
    try {
      await saveInspoWearer(brief.id, next);
      setBrief((current) => (current ? { ...current, belongs_to: next } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save who this is for.");
    } finally {
      setSaving((current) => (current === "person" ? null : current));
    }
  }

  async function upload(chosen: File[]) {
    if (!brief || chosen.length === 0) return;
    setSaving("photo");
    setError(null);
    try {
      for (const file of chosen) {
        const prepared = await toJpegFile(file);
        const saved = await addInspoFile(brief.id, prepared);
        setFiles((current) => [...current, saved]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that photo.");
    } finally {
      setSaving((current) => (current === "photo" ? null : current));
    }
  }

  async function removePhoto(file: InspoFile) {
    setRemovingId(file.id);
    setError(null);
    try {
      await removeInspoFile(file);
      setFiles((current) => current.filter((row) => row.id !== file.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that photo.");
    } finally {
      setRemovingId(null);
    }
  }

  async function addLink() {
    if (!brief) return;
    setSaving("link");
    setError(null);
    try {
      const saved = await addInspoLink(brief.id, linkUrl, linkLabel);
      setLinks((current) => [...current, saved]);
      setLinkUrl("");
      setLinkLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that link.");
    } finally {
      setSaving((current) => (current === "link" ? null : current));
    }
  }

  async function removeLink(linkId: string) {
    setRemovingId(linkId);
    setError(null);
    try {
      await removeInspoLink(linkId);
      setLinks((current) => current.filter((row) => row.id !== linkId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that link.");
    } finally {
      setRemovingId(null);
    }
  }

  const open = products.find((product) => product.id === openId) ?? null;

  if (error && !brief && !missing) return <p className="px-4 py-8 text-sm text-alert">{error}</p>;
  if (missing) {
    return (
      <div className="px-4 py-8">
        <p className="text-sm text-ink/70">That brief is not here.</p>
        <Link href="/closet?screen=inspo" className="mt-4 inline-flex text-sm text-gold-ink">
          Back to inspo
        </Link>
      </div>
    );
  }
  if (!brief) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-6">
      <Link href="/closet?screen=inspo" className="self-start text-sm text-gold-ink">
        Inspo
      </Link>
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Title</span>
        <input
          value={title}
          disabled={saving === "title"}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={(event) => void commitTitle(event.currentTarget.value)}
          className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Description</span>
        <textarea
          value={description}
          disabled={saving === "description"}
          onChange={(event) => setDescription(event.target.value)}
          onBlur={(event) => void commitDescription(event.currentTarget.value)}
          rows={4}
          className="w-full rounded-2xl border border-line bg-white px-3 py-3 text-sm text-ink"
        />
      </label>
      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.14em] text-ink/45">For</p>
        <div className="grid grid-cols-2 gap-2">
          {WEARERS.map((name) => (
            <button
              key={name}
              type="button"
              disabled={saving === "person"}
              aria-pressed={brief.belongs_to === name}
              onClick={() => void commitWearer(name)}
              className={cn(
                "h-11 rounded-full border text-sm",
                brief.belongs_to === name ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
                "disabled:opacity-40",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs uppercase tracking-[0.14em] text-ink/45">Photos</h2>
          <button
            type="button"
            disabled={saving === "photo"}
            onClick={() => photoRef.current?.click()}
            className="text-sm text-gold-ink disabled:opacity-40"
          >
            {saving === "photo" ? "Adding…" : "Add photo"}
          </button>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(event) => {
              const chosen = [...(event.target.files ?? [])];
              event.target.value = "";
              void upload(chosen);
            }}
          />
        </div>
        {files.length > 0 ? (
          <ul className="grid grid-cols-3 gap-2">
            {files.map((file) => (
              <li key={file.id} className="relative">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                  <FramedPhoto src={file.url ?? undefined} />
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${file.file_name}`}
                  disabled={removingId === file.id}
                  onClick={() => void removePhoto(file)}
                  className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-ink disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink/55">No photos yet.</p>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xs uppercase tracking-[0.14em] text-ink/45">Links</h2>
        <div className="flex flex-col gap-2">
          <input
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="https://"
            inputMode="url"
            className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
          />
          <div className="flex gap-2">
            <input
              value={linkLabel}
              onChange={(event) => setLinkLabel(event.target.value)}
              placeholder="Label"
              className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-ink"
            />
            <button
              type="button"
              disabled={saving === "link" || !linkUrl.trim()}
              onClick={() => void addLink()}
              className="h-11 rounded-full bg-gold px-4 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
            >
              {saving === "link" ? "Adding…" : "Add"}
            </button>
          </div>
        </div>
        {links.length > 0 ? (
          <ul className="divide-y divide-line border-y border-line">
            {links.map((link) => (
              <li key={link.id} className="flex items-center gap-3 py-3">
                <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-gold-ink">
                  {link.label || link.url}
                </a>
                <button
                  type="button"
                  disabled={removingId === link.id}
                  onClick={() => void removeLink(link.id)}
                  className="text-sm text-gold-ink disabled:opacity-40"
                >
                  {removingId === link.id ? "Removing…" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="flex flex-col gap-5">
        <h2 className="text-xs uppercase tracking-[0.14em] text-ink/45">Suggestions</h2>
        {products.length === 0 ? (
          <p className="text-sm text-ink/55">Suggestions show up here after they&apos;re found.</p>
        ) : (
          suggestionGroups(products).map((group) => (
            <div key={group.label} className="flex flex-col gap-2">
              <h3 className="text-xs uppercase tracking-[0.14em] text-ink/45">{group.label}</h3>
              <ul className="divide-y divide-line border-y border-line">
                {group.items.map((product) => (
                  <li key={product.id}>
                    <button type="button" onClick={() => setOpenId(product.id)} className="flex w-full items-center gap-3 py-3 text-left">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                        <FramedPhoto src={product.image_url ?? undefined} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{product.name || productHost(product.url)}</span>
                        <span className="mt-1 block truncate text-xs text-ink/50">{product.url}</span>
                        {product.vote && product.vote_note ? (
                          <span className="mt-1 block truncate text-xs text-ink/70">{product.vote_note}</span>
                        ) : null}
                      </span>
                      {product.vote ? <ThumbMark up={product.vote === "up"} /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {open ? (
        <ProductCard
          product={open}
          wearer={brief.belongs_to}
          userId={profile.id}
          displayName={profile.displayName}
          onClose={() => setOpenId(null)}
          onChange={(patch) => setProducts((current) => current.map((row) => (row.id === patch.id ? { ...row, ...patch } : row)))}
        />
      ) : null}
    </div>
  );
}

function ProductCard({
  product,
  wearer: assigned,
  userId,
  displayName,
  onClose,
  onChange,
}: {
  product: InspoProduct;
  wearer: Wearer | null;
  userId: string | null;
  displayName: string;
  onClose: () => void;
  onChange: (patch: Partial<InspoProduct> & { id: string }) => void;
}) {
  const choice = assigned ? { wearer: assigned, ask: false } : wearerChoice(userId, displayName);
  const [wearer, setWearer] = useState<Wearer>(choice.wearer);
  const [note, setNote] = useState(product.vote_note ?? "");
  const [savingNote, setSavingNote] = useState(false);
  const [busy, setBusy] = useState<"vote" | "wishlist" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote(product.vote_note ?? "");
  }, [product.vote_note]);

  async function vote(next: InspoVote) {
    const value = product.vote === next ? null : next;
    setBusy("vote");
    setError(null);
    try {
      await setInspoVote(product.id, value);
      onChange({ id: product.id, vote: value });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that vote.");
    } finally {
      setBusy(null);
    }
  }

  async function commitNote(value: string) {
    if (!product.vote) return;
    const next = value.trim();
    if (next === (product.vote_note ?? "")) {
      setNote(next);
      return;
    }
    setSavingNote(true);
    setError(null);
    try {
      await saveInspoVoteNote(product.id, next);
      setNote(next);
      onChange({ id: product.id, vote_note: next || null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that note.");
    } finally {
      setSavingNote(false);
    }
  }

  async function add() {
    if (product.wishlist_item_id) return;
    setBusy("wishlist");
    setError(null);
    try {
      const wishlistId = await addInspoToWishlist(product, wearer);
      onChange({ id: product.id, wishlist_item_id: wishlistId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that to the wishlist.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white" role="dialog" aria-modal="true" aria-label={product.name || "Suggestion"}>
      <div className="flex items-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
            <FramedPhoto src={product.image_url ?? undefined} />
          </div>
          <div>
            <h2 className="font-display text-3xl text-ink">{product.name || productHost(product.url)}</h2>
            {product.price != null ? <p className="mt-1 text-sm text-ink/70">{money(product.price, product.currency)}</p> : null}
          </div>
          <a href={product.url} target="_blank" rel="noreferrer" className="text-sm text-gold-ink">
            Product page
          </a>
          {product.notes ? <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink/70">{product.notes}</p> : null}
          <div className="flex gap-2">
            <ThumbButton pressed={product.vote === "up"} disabled={busy !== null} label="Thumbs up" onClick={() => void vote("up")} up />
            <ThumbButton pressed={product.vote === "down"} disabled={busy !== null} label="Thumbs down" onClick={() => void vote("down")} />
          </div>
          {product.vote ? (
            <label className="block">
              <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Why</span>
              <textarea
                value={note}
                disabled={savingNote}
                onChange={(event) => setNote(event.target.value)}
                onBlur={(event) => void commitNote(event.currentTarget.value)}
                rows={3}
                placeholder="Add a note"
                className="w-full rounded-2xl border border-line bg-white px-3 py-3 text-sm text-ink"
              />
            </label>
          ) : null}
          {choice.ask ? (
            <div className="grid grid-cols-2 gap-2">
              {WEARERS.map((name) => (
                <button
                  key={name}
                  type="button"
                  disabled={busy !== null || Boolean(product.wishlist_item_id)}
                  onClick={() => setWearer(name)}
                  className={cn(
                    "h-11 rounded-full border text-sm",
                    wearer === name ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            disabled={busy !== null || Boolean(product.wishlist_item_id)}
            onClick={() => void add()}
            className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
          >
            {product.wishlist_item_id ? "On wishlist" : busy === "wishlist" ? "Adding…" : "Add to Wishlist"}
          </button>
          {error ? <p className="text-sm text-alert">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

const SUGGESTION_GROUPS: { vote: InspoVote | null; label: string }[] = [
  { vote: "up", label: "Thumbs up" },
  { vote: null, label: "New" },
  { vote: "down", label: "Thumbs down" },
];

function suggestionGroups(products: InspoProduct[]) {
  return SUGGESTION_GROUPS.map((group) => ({
    label: group.label,
    items: products.filter((product) => product.vote === group.vote),
  })).filter((group) => group.items.length > 0);
}

function ThumbMark({ up }: { up: boolean }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-white" aria-label={up ? "Thumbs up" : "Thumbs down"}>
      <svg viewBox="0 0 24 24" className={cn("h-4 w-4", up ? "" : "rotate-180")} fill="currentColor" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M8 11v9M8 11l3.2-6.2A2 2 0 0 1 13 3.6V8h5.2a2 2 0 0 1 2 2.3l-1 6.2A2 2 0 0 1 17.2 18H8" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function ThumbButton({
  pressed,
  disabled,
  label,
  up,
  onClick,
}: {
  pressed: boolean;
  disabled: boolean;
  label: string;
  up?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-12 flex-1 items-center justify-center rounded-full border",
        pressed ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
        "disabled:opacity-40",
      )}
    >
      <svg viewBox="0 0 24 24" className={cn("h-5 w-5", up ? "" : "rotate-180")} fill={pressed ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M8 11v9M8 11l3.2-6.2A2 2 0 0 1 13 3.6V8h5.2a2 2 0 0 1 2 2.3l-1 6.2A2 2 0 0 1 17.2 18H8" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function wearerChoice(userId: string | null, displayName: string): { wearer: Wearer; ask: boolean } {
  if (userId) {
    try {
      const value = window.localStorage.getItem(`${PERSON_KEY}:${userId}`);
      if (value === "Garrett" || value === "Crystal") return { wearer: value, ask: false };
    } catch {
      // The card still asks which person.
    }
  }
  const first = displayName.trim().split(/\s+/)[0];
  return { wearer: first === "Crystal" ? "Crystal" : "Garrett", ask: true };
}

function productHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Suggestion";
  }
}

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

async function toJpegFile(file: File): Promise<File> {
  if (file.type && !file.type.startsWith("image/")) throw new Error("Use a photo.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't read that photo.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("Couldn't read that photo.");
  if (blob.size > 10_485_760) throw new Error("That photo needs to be under 10 MB.");
  const stem = file.name.replace(/\.[^.]+$/, "").trim() || "Photo";
  return new File([blob], `${stem.slice(0, 170)}.jpg`, { type: "image/jpeg" });
}
