"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ClosetCapture } from "@/components/closet/ClosetCapture";
import { listClosetItems, resolvePhotoMap, WEARERS, type ClosetItem, type Wearer } from "@/lib/closet";
import { cn } from "@/lib/cn";

type PersonFilter = "all" | Wearer;
type View = "card" | "list";

function uniqueValues(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) =>
    a.localeCompare(b),
  );
}

function titleCase(value: string) {
  return value.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function personFromName(name: string): PersonFilter {
  const first = name.trim().split(/\s+/)[0];
  return first === "Crystal" || first === "Garrett" ? first : "all";
}

function FilterSelect({
  label,
  value,
  options,
  format,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  format?: (option: string) => string;
  onChange: (next: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            "h-10 w-full appearance-none truncate rounded-full border bg-white pr-8 pl-3 text-sm text-ink",
            value === "all" ? "border-line" : "border-gold",
          )}
        >
          <option value="all">All</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {format ? format(option) : option}
            </option>
          ))}
        </select>
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink/45"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}

function LayoutToggle({ view, onChange }: { view: View; onChange: (next: View) => void }) {
  return (
    <div className="flex shrink-0 gap-1" role="group" aria-label="Layout">
      <button
        type="button"
        aria-pressed={view === "card"}
        aria-label="Card view"
        onClick={() => onChange("card")}
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full border",
          view === "card" ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
        )}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
      </button>
      <button
        type="button"
        aria-pressed={view === "list"}
        aria-label="List view"
        onClick={() => onChange("list")}
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full border",
          view === "list" ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
        )}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M9 6h12M9 12h12M9 18h12" strokeLinecap="round" />
          <circle cx="5" cy="6" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="5" cy="18" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </button>
    </div>
  );
}

function ItemPhoto({ src }: { src: string | undefined }) {
  if (!src) return <span className="text-xs text-ink/35">No photo</span>;
  return <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />;
}

export function ClosetBoard() {
  const { profile, loading: authLoading } = useAuth();
  const [items, setItems] = useState<ClosetItem[] | null>(null);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());
  const [person, setPerson] = useState<PersonFilter | null>(null);
  const [brand, setBrand] = useState("all");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("all");
  const [view, setView] = useState<View>("card");
  const [error, setError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (authLoading || person !== null) return;
    setPerson(personFromName(profile.displayName));
  }, [authLoading, person, profile.displayName]);

  useEffect(() => {
    let cancel = false;
    listClosetItems()
      .then(async (next) => {
        if (cancel) return;
        setItems(next);
        const resolved = await resolvePhotoMap(next);
        if (!cancel) setPhotos(resolved);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load the closet.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (capturing) return <ClosetCapture onCancel={() => setCapturing(false)} />;
  if (error) return <p className="px-4 py-8 text-sm text-alert">{error}</p>;
  if (!items || person === null) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;

  const brands = uniqueValues(items.map((item) => item.brand));
  const categories = uniqueValues(items.map((item) => item.category));
  const tags = uniqueValues(items.flatMap((item) => item.tags));
  const shown = items.filter((item) => {
    if (person !== "all" && item.belongs_to !== person) return false;
    if (brand !== "all" && item.brand !== brand) return false;
    if (category !== "all" && item.category !== category) return false;
    if (tag !== "all" && !item.tags.some((value) => value.toLowerCase() === tag.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <h1 className="font-display text-3xl text-ink">Closet</h1>
        <p className="mt-1 text-sm text-ink/60">Clothes, shoes, jewelry, and everything else you already own.</p>
      </header>
      <button
        type="button"
        onClick={() => setCapturing(true)}
        className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase"
      >
        Add item
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(["all", ...WEARERS] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={person === value}
              onClick={() => setPerson(value)}
              className={cn(
                "h-10 rounded-full border px-4 text-sm",
                person === value ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
              )}
            >
              {value === "all" ? "All" : value}
            </button>
          ))}
        </div>
        <LayoutToggle view={view} onChange={setView} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <FilterSelect label="Brand" value={brand} options={brands} onChange={setBrand} />
        <FilterSelect label="Category" value={category} options={categories} onChange={setCategory} />
        <FilterSelect label="Tags" value={tag} options={tags} format={titleCase} onChange={setTag} />
      </div>
      {shown.length === 0 ? (
        <p className="py-10 text-sm text-ink/55">{items.length === 0 ? "Nothing here yet. Add the first photo." : "Nothing in this filter."}</p>
      ) : view === "card" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((item) => (
            <li key={item.id}>
              <Link href={`/closet/${item.id}`} className="block">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                  <ItemPhoto src={photos.get(item.id)} />
                </div>
                <p className="mt-2 truncate text-sm text-ink">{item.name}</p>
                <p className="truncate text-xs text-ink/50">{[item.belongs_to, item.category].filter(Boolean).join(" · ")}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((item) => (
            <li key={item.id}>
              <Link href={`/closet/${item.id}`} className="flex items-center gap-3 py-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                  <ItemPhoto src={photos.get(item.id)} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{item.name}</p>
                  <p className="truncate text-xs text-ink/50">
                    {[item.belongs_to, item.category, item.brand].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
