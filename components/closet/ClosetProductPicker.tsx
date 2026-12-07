"use client";

import { useRef, useState } from "react";

type ProductHit = {
  name: string;
  brand: string | null;
  retailer: string | null;
  price: number | null;
  currency: string | null;
  image: string | null;
  pageUrl: string;
};

export function ClosetProductPicker({ id, seed, onSaved }: { id: string; seed: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(seed);
  const [results, setResults] = useState<ProductHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const request = useRef<AbortController | null>(null);

  async function search() {
    const text = query.trim();
    if (text.length < 2) {
      setError("Enter a product name or paste a link.");
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSearching(true);
    setError(null);
    setResults([]);
    setSearched(false);
    try {
      const response = await fetch("/api/closet/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: text }),
        signal: controller.signal,
      });
      const payload = (await response.json()) as { results?: ProductHit[]; error?: string };
      if (!response.ok) throw new Error(payload.error || "The search could not run.");
      setResults(payload.results ?? []);
      setSearched(true);
    } catch (err) {
      if (controller.signal.aborted) return;
      setResults([]);
      setError(err instanceof Error ? err.message : "The search could not run.");
    } finally {
      if (request.current === controller) setSearching(false);
    }
  }

  async function pick(hit: ProductHit) {
    if (picking) return;
    setPicking(hit.pageUrl);
    setError(null);
    try {
      const response = await fetch(`/api/closet/${id}/product`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pageUrl: hit.pageUrl }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Couldn't update that item.");
      setOpen(false);
      setResults([]);
      setSearched(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update that item.");
    } finally {
      setPicking(null);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setQuery((current) => current || seed);
          setOpen(true);
        }}
        className="h-12 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase"
      >
        Change product
      </button>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void search();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-[0.14em] text-ink/45">Find the right one</p>
        <button
          type="button"
          onClick={() => {
            request.current?.abort();
            setOpen(false);
            setSearching(false);
            setError(null);
          }}
          className="text-sm text-gold-ink"
        >
          Cancel
        </button>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Name, or paste a product link"
        aria-label="Product search"
        className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
      />
      <button
        type="submit"
        disabled={searching || picking !== null}
        className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
      >
        {searching ? "Searching…" : "Search"}
      </button>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {searched && results.length === 0 ? (
        <p className="text-sm text-ink/70">No products came back. Try another name, or paste the product link.</p>
      ) : null}
      {results.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {results.map((hit) => {
            const meta = [hit.brand, hit.retailer, priceLabel(hit.price, hit.currency)].filter(Boolean).join(" · ");
            const busy = picking === hit.pageUrl;
            return (
              <li key={hit.pageUrl}>
                <button
                  type="button"
                  disabled={picking !== null}
                  onClick={() => void pick(hit)}
                  className="flex w-full items-center gap-3 py-3 text-left disabled:opacity-40"
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                    <HitPhoto src={hit.image} />
                  </div>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{busy ? "Saving…" : hit.name}</span>
                    {meta ? <span className="block truncate text-xs text-ink/50">{meta}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </form>
  );
}

function HitPhoto({ src }: { src: string | null }) {
  const [ok, setOk] = useState(true);
  if (!src || !ok) return <span className="text-[10px] text-ink/35">No photo</span>;
  return <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={() => setOk(false)} />;
}

function priceLabel(price: number | null, currency: string | null) {
  if (price == null) return null;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency ?? "USD" }).format(price);
  } catch {
    return null;
  }
}
