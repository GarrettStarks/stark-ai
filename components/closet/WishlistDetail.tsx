"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FramedPhoto } from "@/components/closet/ClosetPhoto";
import { getWishlistItem, removeWishlistItem, wishlistLink, type WishlistItem } from "@/lib/closet";

export function WishlistDetail({ id }: { id: string }) {
  const router = useRouter();
  const [item, setItem] = useState<WishlistItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setItem(null);
    setMissing(false);
    setError(null);
    setExpanded(false);
    getWishlistItem(id)
      .then((next) => {
        if (cancel) return;
        if (!next) {
          setMissing(true);
          return;
        }
        setItem(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load that item.");
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  async function remove() {
    if (!item || removing) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await removeWishlistItem(item.id);
      router.push("/closet?screen=wishlist");
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : "Couldn't remove that item.");
      setRemoving(false);
    }
  }

  if (error) return <p className="px-4 py-8 text-sm text-alert">{error}</p>;
  if (missing) {
    return (
      <div className="px-4 py-8">
        <p className="text-sm text-ink/70">That item is not on the wishlist.</p>
        <Link href="/closet?screen=wishlist" className="mt-4 inline-flex text-sm text-gold-ink">
          Back to wishlist
        </Link>
      </div>
    );
  }
  if (!item) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;

  const product = wishlistLink(item.link);
  const rows = [
    item.size ? { label: "Size", value: item.size } : null,
    item.season ? { label: "Season", value: titleCase(item.season) } : null,
    item.purpose ? { label: "Purpose", value: titleCase(item.purpose) } : null,
    item.price != null ? { label: "Price", value: wishMoney(item.price, item.currency) } : null,
    item.notes ? { label: "Notes", value: item.notes } : null,
  ].filter((row): row is { label: string; value: string } => Boolean(row));

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <Link href="/closet?screen=wishlist" className="self-start text-sm text-gold-ink">
        Wishlist
      </Link>
      {item.image_url ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="View photo"
          className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-white"
        >
          <FramedPhoto src={item.image_url} />
        </button>
      ) : (
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
          <FramedPhoto src={undefined} />
        </div>
      )}
      {expanded && item.image_url ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Photo">
          <div className="flex items-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <FramedPhoto src={item.image_url} />
          </div>
        </div>
      ) : null}
      <div>
        <h1 className="font-display text-3xl text-ink">{item.name}</h1>
        <p className="mt-1 text-sm text-ink/55">
          {item.belongs_to}
          {item.gift_hidden ? <span className="text-alert"> · Hidden</span> : null}
        </p>
      </div>
      {product ? (
        <a href={product} target="_blank" rel="noreferrer" className="text-sm text-gold-ink">
          Product page
        </a>
      ) : null}
      {rows.length > 0 ? (
        <dl className="divide-y divide-line border-y border-line">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-xs uppercase tracking-[0.14em] text-ink/45">{row.label}</dt>
              <dd className="min-w-0 flex-1 text-right text-sm break-words whitespace-pre-wrap text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {removeError ? <p className="text-sm text-alert">{removeError}</p> : null}
      <button type="button" disabled={removing} onClick={() => void remove()} className="self-start text-sm text-gold-ink disabled:opacity-40">
        {removing ? "Removing…" : "Remove"}
      </button>
    </div>
  );
}

function titleCase(value: string) {
  return value.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function wishMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
