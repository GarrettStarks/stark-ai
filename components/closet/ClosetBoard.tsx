"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ClosetCapture } from "@/components/closet/ClosetCapture";
import { FramedPhoto } from "@/components/closet/ClosetPhoto";
import { attachToBundle, closetDateLabel, closetDatePast, listClosetItems, resolvePhotoMap, setGiftHidden, WEARERS, type ClosetItem, type Wearer } from "@/lib/closet";
import { cn } from "@/lib/cn";

type PersonFilter = "all" | Wearer;
type View = "card" | "list";
type Screen = "closet" | "orders" | "returns";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "closet", label: "Closet" },
  { id: "orders", label: "Orders" },
  { id: "returns", label: "Returns" },
];

function onOrder(item: ClosetItem) {
  return item.status === "ordered" || item.status === "shipped";
}

function inCloset(item: ClosetItem) {
  return !onOrder(item) && item.status !== "returned";
}

function lookupLabel(item: ClosetItem): string | null {
  if (item.lookup_status === "processing") return "Processing";
  if (item.lookup_status === "not_found") return "Couldn't find this";
  if (item.lookup_status === "failed") return "Search failed";
  return null;
}

function readyToBundle(item: ClosetItem) {
  return item.lookup_status == null || item.lookup_status === "found" || item.lookup_status === "manual";
}

function uniqueValues(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) =>
    a.localeCompare(b),
  );
}

function ReturnCaption({ item }: { item: ClosetItem }) {
  const due = closetDateLabel(item.return_by);
  const late = closetDatePast(item.return_by);
  const lead = [item.belongs_to, item.return_location_name].filter(Boolean).join(" · ");
  const hidden = item.gift_hidden;
  return (
    <p className="truncate text-xs text-ink/50">
      {lead}
      {due ? (
        <>
          {lead ? " · " : null}
          <span className={late ? "text-alert" : undefined}>Return by {due}</span>
        </>
      ) : null}
      {hidden ? <span className="text-alert">{lead || due ? " · Hidden" : "Hidden"}</span> : null}
    </p>
  );
}

function titleCase(value: string) {
  return value.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function personFromName(name: string): PersonFilter {
  const first = name.trim().split(/\s+/)[0];
  return first === "Crystal" || first === "Garrett" ? first : "all";
}

const PERSON_KEY = "closet-person";

function storedPerson(userId: string | null): PersonFilter | null {
  if (!userId) return null;
  try {
    const value = window.localStorage.getItem(`${PERSON_KEY}:${userId}`);
    if (value === "all" || value === "Garrett" || value === "Crystal") return value;
  } catch {
    return null;
  }
  return null;
}

function rememberPerson(userId: string | null, value: PersonFilter) {
  if (!userId) return;
  try {
    window.localStorage.setItem(`${PERSON_KEY}:${userId}`, value);
  } catch {
    // The choice still lasts until this page is left.
  }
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

function SelectCircle({
  checked,
  locked,
  label,
  onClick,
}: {
  checked: boolean;
  locked?: boolean;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={checked}
      disabled={locked}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick?.();
      }}
      className="absolute top-2 left-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-transparent"
    >
      <span
        className={cn(
          "flex h-5 w-5 items-center justify-center rounded-full border",
          checked ? "border-gold bg-gold text-white" : "border-[#d5d5d5]",
        )}
      >
        {checked ? (
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
            <path d="M5 12.5 9.5 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

function ActionSheet({
  name,
  hidden,
  onClose,
  onBundle,
  onHide,
}: {
  name: string;
  hidden: boolean;
  onClose: () => void;
  onBundle: () => void;
  onHide: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative w-full rounded-t-3xl bg-white px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <p className="truncate text-sm text-ink/55">{name}</p>
        <button type="button" onClick={onBundle} className="mt-1 flex h-12 w-full items-center text-left text-base text-ink">
          Bundle
        </button>
        <button type="button" onClick={onHide} className="flex h-12 w-full items-center text-left text-base text-ink">
          {hidden ? "Show" : "Hide"}
        </button>
      </div>
    </div>
  );
}

function matchesFilter(item: ClosetItem, person: PersonFilter, brand: string, category: string, tag: string) {
  if (person !== "all" && item.belongs_to !== person) return false;
  if (brand !== "all" && item.brand !== brand) return false;
  if (category !== "all" && item.category !== category) return false;
  if (tag !== "all" && !item.tags.some((value) => value.toLowerCase() === tag.toLowerCase())) return false;
  return true;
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
  const [screen, setScreen] = useState<Screen>("closet");
  const [error, setError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [sheetItem, setSheetItem] = useState<ClosetItem | null>(null);
  const [bundleMasterId, setBundleMasterId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (authLoading || person !== null) return;
    setPerson(storedPerson(profile.id) ?? personFromName(profile.displayName));
  }, [authLoading, person, profile.id, profile.displayName]);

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
  }, [reloadKey]);

  const processing = items?.some((item) => item.lookup_status === "processing") ?? false;
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => setReloadKey((value) => value + 1), 4000);
    return () => window.clearInterval(timer);
  }, [processing]);

  if (capturing) return <ClosetCapture onCancel={() => setCapturing(false)} />;
  if (error) return <p className="px-4 py-8 text-sm text-alert">{error}</p>;
  if (!items || person === null) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;

  const brands = uniqueValues(items.map((item) => item.brand));
  const categories = uniqueValues(items.map((item) => item.category));
  const tags = uniqueValues(items.flatMap((item) => item.tags));
  const childrenByParent = new Map<string, ClosetItem[]>();
  for (const item of items) {
    if (!item.bundle_parent_id) continue;
    const group = childrenByParent.get(item.bundle_parent_id) ?? [];
    group.push(item);
    childrenByParent.set(item.bundle_parent_id, group);
  }
  const shown = items.filter((item) => {
    if (screen === "orders") {
      if (item.bundle_parent_id) {
        const parent = items.find((row) => row.id === item.bundle_parent_id);
        if (parent && (onOrder(parent) || parent.id === bundleMasterId)) return false;
      }
      if (!onOrder(item) && item.id !== bundleMasterId) return false;
      if (item.id === bundleMasterId) return true;
      const family = item.bundle_parent_id ? [item] : [item, ...(childrenByParent.get(item.id) ?? [])];
      return family.some((member) => onOrder(member) && matchesFilter(member, person, brand, category, tag));
    }
    if (screen === "returns") return item.status === "returned" && matchesFilter(item, person, brand, category, tag);
    if (!inCloset(item) || item.bundle_parent_id) return false;
    if (item.id === bundleMasterId) return true;
    const family = [item, ...(childrenByParent.get(item.id) ?? [])];
    return family.some((member) => inCloset(member) && matchesFilter(member, person, brand, category, tag));
  });
  const screenCount = items.filter((item) => {
    if (screen === "orders") {
      if (!onOrder(item)) return false;
      const parent = item.bundle_parent_id ? items.find((row) => row.id === item.bundle_parent_id) : null;
      return !parent || !onOrder(parent);
    }
    return screen === "returns" ? item.status === "returned" : inCloset(item) && !item.bundle_parent_id;
  }).length;

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function startBundle() {
    if (!sheetItem) return;
    setBundleMasterId(sheetItem.id);
    setSelected(new Set());
    setBundleError(null);
    setView("card");
    setSheetItem(null);
  }

  function cancelBundle() {
    setBundleMasterId(null);
    setSelected(new Set());
    setBundleError(null);
  }

  async function attach() {
    if (!bundleMasterId || selected.size === 0) return;
    setAttaching(true);
    setBundleError(null);
    const childIds = [...selected];
    try {
      await attachToBundle(bundleMasterId, childIds);
      const attached = new Set(childIds);
      setItems((current) =>
        current?.map((item) => (attached.has(item.id) ? { ...item, bundle_parent_id: bundleMasterId } : item)) ?? current,
      );
      cancelBundle();
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : "Couldn't bundle those items.");
    } finally {
      setAttaching(false);
    }
  }

  function caption(item: ClosetItem, brandName?: string | null) {
    const label = lookupLabel(item);
    if (label) return [item.belongs_to, label].filter(Boolean).join(" · ");
    const pieces = childrenByParent.get(item.id)?.length ?? 0;
    const setCount = pieces > 0 ? `${pieces + 1} in this set` : null;
    return [item.belongs_to, item.category, brandName, setCount].filter(Boolean).join(" · ");
  }

  function ItemCaption({ item, brandName, hiddenFirst = false }: { item: ClosetItem; brandName?: string | null; hiddenFirst?: boolean }) {
    if (screen === "returns") {
      const parent = item.bundle_parent_id ? items?.find((row) => row.id === item.bundle_parent_id) : null;
      return (
        <ReturnCaption
          item={{
            ...item,
            return_by: parent?.return_by ?? item.return_by,
            return_location_name: parent?.return_location_name ?? item.return_location_name,
          }}
        />
      );
    }
    const text = caption(item, brandName);
    const hidden = item.gift_hidden ? <span className="text-alert">Hidden</span> : null;
    return (
      <p className="truncate text-xs text-ink/50">
        {hiddenFirst && hidden ? (
          <>
            {hidden}
            {text ? " · " : null}
          </>
        ) : null}
        {text}
        {!hiddenFirst && hidden ? <span className="text-alert">{text ? " · Hidden" : "Hidden"}</span> : null}
      </p>
    );
  }

  function giftIds(item: ClosetItem) {
    return [item, ...(childrenByParent.get(item.id) ?? [])].map((member) => member.id);
  }

  async function hideItems(targets: ClosetItem[], hidden: boolean) {
    if (!profile.id || targets.length === 0) return;
    const ids = [...new Set(targets.flatMap((item) => giftIds(item)))];
    if (ids.length === 0) return;
    setHidingId(targets[0].id);
    setGiftError(null);
    try {
      await setGiftHidden(ids, hidden, profile.id);
      const hiddenBy = hidden ? profile.id : null;
      const changed = new Set(ids);
      setItems((current) =>
        current?.map((row) => (changed.has(row.id) ? { ...row, gift_hidden: hidden, gift_hidden_by: hiddenBy } : row)) ?? current,
      );
      setSheetItem(null);
      cancelBundle();
    } catch (err) {
      setGiftError(err instanceof Error ? err.message : "Could not update that gift.");
    } finally {
      setHidingId(null);
    }
  }

  function hideSheetItem() {
    if (!sheetItem) return;
    void hideItems([sheetItem], !sheetItem.gift_hidden);
  }

  function circleFor(item: ClosetItem) {
    if (bundleMasterId) {
      if (item.id === bundleMasterId) return <SelectCircle checked locked label="Master item" />;
      if (childrenByParent.has(item.id)) return null;
      const checked = selected.has(item.id);
      return (
        <SelectCircle
          checked={checked}
          label={checked ? `Remove ${item.name} from the bundle` : `Add ${item.name} to the bundle`}
          onClick={() => toggleSelected(item.id)}
        />
      );
    }
    return <SelectCircle checked={false} label={`Actions for ${item.name}`} onClick={() => setSheetItem(item)} />;
  }

  function openScreen(next: Screen) {
    setScreen(next);
    cancelBundle();
  }

  const choosing = bundleMasterId !== null;
  const blurb =
    choosing
      ? "Choose the other colors and pieces."
      : screen === "orders"
        ? "Pieces on the way. Keep one to add it to the closet."
        : screen === "returns"
          ? "Pieces you're sending back."
          : "Clothes, shoes, jewelry, and everything else you already own.";

  return (
    <div className={cn("mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 lg:px-8", choosing && "pb-28")}>
      <header>
        <h1 className="font-display text-3xl text-ink">Closet</h1>
        <p className="mt-1 text-sm text-ink/60">{blurb}</p>
      </header>
      {choosing ? null : (
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
            {SCREENS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={screen === entry.id}
                onClick={() => openScreen(entry.id)}
                className={cn(
                  "h-10 shrink-0 border-b-2 text-sm",
                  screen === entry.id ? "border-gold text-ink" : "border-transparent text-ink/45",
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Add item"
            onClick={() => setCapturing(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center text-ink"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(["all", ...WEARERS] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={person === value}
              onClick={() => {
                setPerson(value);
                rememberPerson(profile.id, value);
              }}
              className={cn(
                "h-10 rounded-full border px-4 text-sm",
                person === value ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
              )}
            >
              {value === "all" ? "All" : value}
            </button>
          ))}
        </div>
        {choosing ? null : <LayoutToggle view={view} onChange={setView} />}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <FilterSelect label="Brand" value={brand} options={brands} onChange={setBrand} />
        <FilterSelect label="Category" value={category} options={categories} onChange={setCategory} />
        <FilterSelect label="Tags" value={tag} options={tags} format={titleCase} onChange={setTag} />
      </div>
      {giftError ? <p className="text-sm text-alert">{giftError}</p> : null}
      {shown.length === 0 ? (
        <p className="py-10 text-sm text-ink/55">
          {screenCount === 0
            ? screen === "orders"
              ? "Nothing on order."
              : screen === "returns"
                ? "Nothing to return."
                : "Nothing here yet. Add the first photo."
            : "Nothing in this filter."}
        </p>
      ) : view === "card" || choosing ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((item) => {
            const body = (
              <>
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                  <FramedPhoto src={photos.get(item.id)} crop={item.photo_crop} />
                </div>
                <p className="mt-2 truncate text-sm text-ink">
                  {item.name}
                  {item.quantity > 1 ? <span className="text-ink/45"> × {item.quantity}</span> : null}
                </p>
                <ItemCaption item={item} hiddenFirst={screen === "orders"} />
              </>
            );
            return (
              <li key={item.id} className="relative">
                {(screen === "closet" || screen === "orders") && readyToBundle(item) ? circleFor(item) : null}
                {choosing ? <div>{body}</div> : <Link href={`/closet/${item.id}`} className="block">{body}</Link>}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((item) => (
            <li key={item.id}>
              <Link href={`/closet/${item.id}`} className="flex items-center gap-3 py-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                  <FramedPhoto src={photos.get(item.id)} crop={item.photo_crop} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">
                    {item.name}
                    {item.quantity > 1 ? <span className="text-ink/45"> × {item.quantity}</span> : null}
                  </p>
                  <ItemCaption item={item} brandName={item.brand} hiddenFirst={screen === "orders"} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sheetItem ? (
        <ActionSheet
          name={sheetItem.name}
          hidden={sheetItem.gift_hidden}
          onClose={() => setSheetItem(null)}
          onBundle={startBundle}
          onHide={hideSheetItem}
        />
      ) : null}
      {choosing ? (
        <div className="dock-above fixed inset-x-0 z-50 border-t border-line bg-white px-4 py-3 lg:left-[12.5rem]">
          {bundleError || giftError ? (
            <p className="mx-auto mb-2 max-w-5xl text-sm text-alert">{bundleError || giftError}</p>
          ) : null}
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <button type="button" onClick={cancelBundle} className="text-sm text-gold-ink">
              Cancel
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!profile.id || hidingId !== null}
                onClick={() => {
                  const master = items.find((item) => item.id === bundleMasterId);
                  if (!master) return;
                  void hideItems([master, ...items.filter((item) => selected.has(item.id))], !master.gift_hidden);
                }}
                className="h-11 rounded-full border border-line bg-white px-5 text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
              >
                {items.find((item) => item.id === bundleMasterId)?.gift_hidden ? "Show" : "Hide"}
              </button>
              <button
                type="button"
                disabled={selected.size === 0 || attaching}
                onClick={() => void attach()}
                className="h-11 rounded-full bg-gold px-5 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
              >
                {attaching ? "Attaching…" : selected.size === 0 ? "Attach" : `Attach ${selected.size}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
