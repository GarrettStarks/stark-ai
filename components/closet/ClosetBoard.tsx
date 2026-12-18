"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { ClosetCapture } from "@/components/closet/ClosetCapture";
import { FramedPhoto } from "@/components/closet/ClosetPhoto";
import { OutfitGenerator } from "@/components/closet/OutfitGenerator";
import { archiveReturn, attachToBundle, bundleReturns, closetDateLabel, closetDatePast, createInspo, listClosetItems, listInspo, listInspoCovers, listWishlist, resolvePhotoMap, setGiftHidden, setReturnStatus, setWishlistHidden, WEARERS, type ClosetItem, type InspoBrief, type Wearer, type WishlistItem } from "@/lib/closet";
import { cn } from "@/lib/cn";

type PersonFilter = "all" | Wearer;
type View = "card" | "list";
type Screen = "closet" | "outfits" | "orders" | "returns" | "wishlist" | "inspo";

const SCREENS: { id: Screen; label: string }[] = [
  { id: "closet", label: "Closet" },
  { id: "outfits", label: "Outfits" },
  { id: "orders", label: "Orders" },
  { id: "returns", label: "Returns" },
  { id: "wishlist", label: "Wishlist" },
  { id: "inspo", label: "Inspo" },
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
  const confirmed = item.return_status === "confirmed";
  const started = Boolean(lead || due);
  return (
    <p className="truncate text-xs text-ink/50">
      {lead}
      {due ? (
        <>
          {lead ? " · " : null}
          <span className={late ? "text-alert" : undefined}>Return by {due}</span>
        </>
      ) : null}
      {confirmed ? <span className="text-gold-ink">{started ? " · " : null}Confirmed Received</span> : null}
      {hidden ? <span className="text-alert">{started || confirmed ? " · Hidden" : "Hidden"}</span> : null}
    </p>
  );
}

type ReturnGroup = { id: string; items: ClosetItem[] };

function groupLocation(group: ReturnGroup) {
  return group.items.find((item) => item.return_location_name)?.return_location_name ?? "";
}

function groupStores(group: ReturnGroup) {
  return [...new Set(group.items.map((item) => item.retailer).filter((value): value is string => Boolean(value)))].join(", ");
}

function returnTitle(group: ReturnGroup) {
  if (group.items.length === 1) return group.items[0].name;
  return group.items[0].return_code || `${group.items.length} items`;
}

function returnGroups(
  items: ClosetItem[],
  person: PersonFilter,
  brand: string,
  category: string,
  tag: string,
  masterId: string | null,
  archived: boolean,
): ReturnGroup[] {
  const map = new Map<string, ClosetItem[]>();
  for (const item of items) {
    if (item.status !== "returned" || Boolean(item.return_archived_at) !== archived) continue;
    const id = item.return_id ?? item.id;
    const group = map.get(id) ?? [];
    group.push(item);
    map.set(id, group);
  }
  return [...map.entries()]
    .map(([id, members]) => ({ id, items: [...members].sort((a, b) => a.name.localeCompare(b.name)) }))
    .filter((group) => masterId === group.id || group.items.some((item) => matchesFilter(item, person, brand, category, tag)))
    .sort((a, b) => {
      const an = groupLocation(a);
      const bn = groupLocation(b);
      if (!an && bn) return 1;
      if (an && !bn) return -1;
      const byLocation = an.localeCompare(bn, undefined, { sensitivity: "base" });
      if (byLocation) return byLocation;
      return returnTitle(a).localeCompare(returnTitle(b));
    });
}

function ReturnListCaption({ group }: { group: ReturnGroup }) {
  const dated = group.items.find((item) => item.return_by) ?? group.items[0];
  const due = closetDateLabel(dated.return_by);
  const late = closetDatePast(dated.return_by);
  const people = [...new Set(group.items.map((item) => item.belongs_to).filter(Boolean))].join(", ");
  const lead = [groupStores(group), people, groupLocation(group), dated.return_code].filter(Boolean).join(" · ");
  const hidden = group.items.some((item) => item.gift_hidden);
  const confirmed = group.items.some((item) => item.return_status === "confirmed");
  const started = Boolean(lead || due);
  return (
    <p className="truncate text-xs text-ink/50">
      {lead}
      {due ? (
        <>
          {lead ? " · " : null}
          <span className={late ? "text-alert" : undefined}>Return by {due}</span>
        </>
      ) : null}
      {confirmed ? <span className="text-gold-ink">{started ? " · " : null}Confirmed Received</span> : null}
      {hidden ? <span className="text-alert">{started || confirmed ? " · Hidden" : "Hidden"}</span> : null}
    </p>
  );
}

function titleCase(value: string) {
  return value.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function defaultWearer(person: PersonFilter | null, displayName: string): Wearer {
  if (person === "Garrett" || person === "Crystal") return person;
  const first = displayName.trim().split(/\s+/)[0];
  return first === "Crystal" ? "Crystal" : "Garrett";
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
  onConfirm,
  onArchive,
  pending,
  error,
}: {
  name: string;
  hidden: boolean;
  onClose: () => void;
  onBundle?: () => void;
  onHide?: () => void;
  onConfirm?: () => void;
  onArchive?: () => void;
  pending?: "confirm" | "archive" | null;
  error?: string | null;
}) {
  const busy = Boolean(pending);
  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative w-full rounded-t-3xl bg-white px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <p className="truncate text-sm text-ink/55">{name}</p>
        {error ? <p className="mt-2 text-sm text-alert">{error}</p> : null}
        <div className="mt-1">
          {onConfirm ? (
            <button type="button" disabled={busy} onClick={onConfirm} className="flex h-12 w-full items-center text-left text-base text-ink disabled:opacity-40">
              {pending === "confirm" ? "Saving…" : "Confirmed Received"}
            </button>
          ) : null}
          {onArchive ? (
            <button type="button" disabled={busy} onClick={onArchive} className="flex h-12 w-full items-center text-left text-base text-ink disabled:opacity-40">
              {pending === "archive" ? "Archiving…" : "Archive"}
            </button>
          ) : null}
          {onBundle ? (
            <button type="button" disabled={busy} onClick={onBundle} className="flex h-12 w-full items-center text-left text-base text-ink disabled:opacity-40">
              Bundle
            </button>
          ) : null}
          {onHide ? (
            <button type="button" disabled={busy} onClick={onHide} className="flex h-12 w-full items-center text-left text-base text-ink disabled:opacity-40">
              {hidden ? "Show" : "Hide"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function WishlistList({
  items,
  error,
  view,
  person,
  season,
  purpose,
  onActions,
}: {
  items: WishlistItem[] | null;
  error: string | null;
  view: View;
  person: PersonFilter;
  season: string;
  purpose: string;
  onActions: (item: WishlistItem) => void;
}) {
  if (error) return <p className="text-sm text-alert">{error}</p>;
  if (!items) return <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>;
  const shown = items.filter((item) => {
    if (person !== "all" && item.belongs_to !== person) return false;
    if (season !== "all" && item.season !== season) return false;
    if (purpose !== "all" && item.purpose !== purpose) return false;
    return true;
  });
  if (shown.length === 0) {
    return <p className="py-10 text-sm text-ink/55">{items.length === 0 ? "Nothing on the wishlist." : "Nothing in this filter."}</p>;
  }
  if (view === "list") {
    return (
      <ul className="divide-y divide-line border-y border-line">
        {shown.map((item) => (
          <li key={item.id}>
            <WishLink item={item} className="flex items-center gap-3 py-3">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                <FramedPhoto src={item.image_url ?? undefined} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{item.name}</span>
                <WishCaption item={item} />
              </span>
              <WishPrice item={item} />
            </WishLink>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {shown.map((item) => (
        <li key={item.id} className="relative">
          <SelectCircle checked={false} label={`Actions for ${item.name}`} onClick={() => onActions(item)} />
          <WishLink item={item} className="block">
            <span className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
              <FramedPhoto src={item.image_url ?? undefined} />
            </span>
            <span className="mt-2 block truncate text-sm text-ink">{item.name}</span>
            <WishCaption item={item} />
            <span className="mt-1 block">
              <WishPrice item={item} />
            </span>
          </WishLink>
        </li>
      ))}
    </ul>
  );
}

function WishLink({ item, className, children }: { item: WishlistItem; className: string; children: ReactNode }) {
  return (
    <Link href={`/closet/wishlist/${item.id}`} className={className}>
      {children}
    </Link>
  );
}

function WishCaption({ item }: { item: WishlistItem }) {
  const text = [item.belongs_to, item.size, item.season ? titleCase(item.season) : null, item.purpose ? titleCase(item.purpose) : null]
    .filter(Boolean)
    .join(" · ");
  const hidden = item.gift_hidden ? <span className="text-alert">Hidden</span> : null;
  if (!text && !hidden) return null;
  return (
    <span className="mt-1 block truncate text-xs text-ink/50">
      {hidden}
      {hidden && text ? " · " : null}
      {text}
    </span>
  );
}

function WishPrice({ item }: { item: WishlistItem }) {
  if (item.price == null) return null;
  return <span className="shrink-0 text-sm text-ink">{wishMoney(item.price, item.currency)}</span>;
}

function wishMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function matchesFilter(item: ClosetItem, person: PersonFilter, brand: string, category: string, tag: string) {
  if (person !== "all" && item.belongs_to !== person) return false;
  if (brand !== "all" && item.brand !== brand) return false;
  if (category !== "all" && item.category !== category) return false;
  if (tag !== "all" && !item.tags.some((value) => value.toLowerCase() === tag.toLowerCase())) return false;
  return true;
}

function InspoList({
  items,
  covers,
  error,
  drafting,
  title,
  draft,
  wearer,
  creating,
  onTitle,
  onDraft,
  onWearer,
  onCreate,
}: {
  items: InspoBrief[] | null;
  covers: Map<string, string>;
  error: string | null;
  drafting: boolean;
  title: string;
  draft: string;
  wearer: Wearer;
  creating: boolean;
  onTitle: (value: string) => void;
  onDraft: (value: string) => void;
  onWearer: (value: Wearer) => void;
  onCreate: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {drafting ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onCreate();
          }}
          className="flex flex-col gap-3"
        >
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Title</span>
            <input
              value={title}
              onChange={(event) => onTitle(event.target.value)}
              autoFocus
              className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Description</span>
            <textarea
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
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
                  disabled={creating}
                  aria-pressed={wearer === name}
                  onClick={() => onWearer(name)}
                  className={cn(
                    "h-11 rounded-full border text-sm",
                    wearer === name ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={creating || !title.trim() || !draft.trim()}
            className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
          >
            {creating ? "Saving…" : "Create"}
          </button>
        </form>
      ) : null}
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {!items ? (
        <p className="px-6 py-16 text-sm tracking-[0.18em] text-ink/65">Loading…</p>
      ) : items.length === 0 ? (
        <p className="py-10 text-sm text-ink/55">Nothing to look for yet.</p>
      ) : (
        <InspoRows items={items} covers={covers} />
      )}
    </div>
  );
}

function InspoRows({ items, covers }: { items: InspoBrief[]; covers: Map<string, string> }) {
  if (!items.some((item) => covers.has(item.id))) {
    return (
      <ul className="divide-y divide-line border-y border-line">
        {items.map((item) => (
          <li key={item.id}>
            <InspoText item={item} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((item) =>
        covers.has(item.id) ? (
          <li key={item.id}>
            <Link href={`/closet/inspo/${item.id}`} className="block">
              <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                <FramedPhoto src={covers.get(item.id)} />
              </div>
              <InspoCaption item={item} />
            </Link>
          </li>
        ) : (
          <li key={item.id} className="col-span-2 border-b border-line sm:col-span-3">
            <InspoText item={item} />
          </li>
        ),
      )}
    </ul>
  );
}

function InspoCaption({ item }: { item: InspoBrief }) {
  const blurb = inspoBlurb(item);
  return (
    <>
      <p className="mt-2 truncate text-sm text-ink">{item.title}</p>
      {blurb ? <p className="truncate text-xs text-ink/50">{blurb}</p> : null}
      {item.belongs_to ? <p className="truncate text-xs text-ink/50">{item.belongs_to}</p> : null}
    </>
  );
}

function InspoText({ item }: { item: InspoBrief }) {
  const blurb = inspoBlurb(item);
  return (
    <Link href={`/closet/inspo/${item.id}`} className="block py-3">
      {item.belongs_to ? <span className="block text-xs uppercase tracking-[0.14em] text-ink/45">{item.belongs_to}</span> : null}
      <span className="block truncate text-sm text-ink">{item.title}</span>
      {blurb ? <span className="block truncate text-xs text-ink/50">{blurb}</span> : null}
    </Link>
  );
}

function inspoBlurb(item: InspoBrief) {
  const flat = item.description.replace(/\s+/g, " ").trim();
  if (!flat || flat === item.title) return null;
  return flat;
}

export function ClosetBoard({ initialScreen = "closet" }: { initialScreen?: Screen }) {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();
  const [items, setItems] = useState<ClosetItem[] | null>(null);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());
  const [person, setPerson] = useState<PersonFilter | null>(null);
  const [brand, setBrand] = useState("all");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("all");
  const [view, setView] = useState<View>("card");
  const [screen, setScreen] = useState<Screen>(initialScreen);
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
  const [wishes, setWishes] = useState<WishlistItem[] | null>(null);
  const [wishError, setWishError] = useState<string | null>(null);
  const [wishSheet, setWishSheet] = useState<WishlistItem | null>(null);
  const [season, setSeason] = useState("all");
  const [purpose, setPurpose] = useState("all");
  const [inspo, setInspo] = useState<InspoBrief[] | null>(null);
  const [inspoCovers, setInspoCovers] = useState<Map<string, string>>(new Map());
  const [inspoError, setInspoError] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draft, setDraft] = useState("");
  const [draftWearer, setDraftWearer] = useState<Wearer>("Garrett");
  const [creating, setCreating] = useState(false);
  const [returnMasterId, setReturnMasterId] = useState<string | null>(null);
  const [returnCode, setReturnCode] = useState("");
  const [returnSheetId, setReturnSheetId] = useState<string | null>(null);
  const [returnList, setReturnList] = useState<"active" | "archived">("active");
  const [returnPending, setReturnPending] = useState<"confirm" | "archive" | null>(null);
  const [returnError, setReturnError] = useState<string | null>(null);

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

  useEffect(() => {
    let cancel = false;
    listWishlist()
      .then((next) => {
        if (!cancel) setWishes(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setWishError(err instanceof Error ? err.message : "Couldn't load the wishlist.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    let cancel = false;
    Promise.all([listInspo(), listInspoCovers()])
      .then(([next, nextCovers]) => {
        if (cancel) return;
        setInspo(next);
        setInspoCovers(nextCovers);
      })
      .catch((err: unknown) => {
        if (!cancel) setInspoError(err instanceof Error ? err.message : "Couldn't load inspo.");
      });
    return () => {
      cancel = true;
    };
  }, []);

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
    if (screen === "returns") {
      return (
        item.status === "returned" &&
        Boolean(item.return_archived_at) === (returnList === "archived") &&
        matchesFilter(item, person, brand, category, tag)
      );
    }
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
    return screen === "returns"
      ? item.status === "returned" && Boolean(item.return_archived_at) === (returnList === "archived")
      : inCloset(item) && !item.bundle_parent_id;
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

  async function hideWishes(targets: WishlistItem[], hidden: boolean) {
    if (!profile.id || targets.length === 0) return;
    const ids = [...new Set(targets.map((item) => item.id))];
    setHidingId(targets[0].id);
    setGiftError(null);
    try {
      await setWishlistHidden(ids, hidden, profile.id);
      const hiddenBy = hidden ? profile.id : null;
      const changed = new Set(ids);
      setWishes((current) =>
        current?.map((row) => (changed.has(row.id) ? { ...row, gift_hidden: hidden, gift_hidden_by: hiddenBy } : row)) ?? current,
      );
      setWishSheet(null);
    } catch (err) {
      setGiftError(err instanceof Error ? err.message : "Could not update that gift.");
    } finally {
      setHidingId(null);
    }
  }

  function hideWishSheet() {
    if (!wishSheet || hidingId) return;
    void hideWishes([wishSheet], !wishSheet.gift_hidden);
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
    setReturnMasterId(null);
    setReturnCode("");
    setReturnSheetId(null);
    setReturnList("active");
    setReturnError(null);
    setWishSheet(null);
    setDrafting(false);
    const url = next === "closet" ? "/closet" : `/closet?screen=${next}`;
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(window.history.state, "", url);
    }
  }

  async function createBrief() {
    setCreating(true);
    setInspoError(null);
    try {
      const created = await createInspo(draftTitle, draft, draftWearer);
      setDraft("");
      setDraftTitle("");
      setDrafting(false);
      router.push(`/closet/inspo/${created.id}`);
    } catch (err) {
      setInspoError(err instanceof Error ? err.message : "Couldn't save that brief.");
      setCreating(false);
    }
  }

  function startReturnBundle() {
    if (!returnSheet) return;
    setBundleMasterId(null);
    setReturnMasterId(returnSheet.id);
    setReturnCode(returnSheet.items[0]?.return_code ?? "");
    setSelected(new Set());
    setBundleError(null);
    setView("card");
    setReturnSheetId(null);
  }

  async function attachReturns() {
    if (!returnMasterId || selected.size === 0 || !returnCode.trim()) return;
    const master = groups.find((group) => group.id === returnMasterId);
    if (!master) return;
    const itemIds = groups.filter((group) => selected.has(group.id)).flatMap((group) => group.items.map((item) => item.id));
    setAttaching(true);
    setBundleError(null);
    try {
      await bundleReturns(returnMasterId, itemIds, returnCode);
      const code = returnCode.trim().replace(/\s+/g, " ");
      const moved = new Set(itemIds);
      const lead = master.items[0];
      const confirmed =
        master.items.some((item) => item.return_status === "confirmed") ||
        groups.some((group) => selected.has(group.id) && group.items.some((item) => item.return_status === "confirmed"));
      setItems(
        (current) =>
          current?.map((item) => {
            if (item.return_id === returnMasterId) {
              return confirmed ? { ...item, return_code: code, return_status: "confirmed" } : { ...item, return_code: code };
            }
            if (!moved.has(item.id)) return item;
            return {
              ...item,
              return_id: returnMasterId,
              return_code: code,
              return_by: lead.return_by,
              return_location_id: lead.return_location_id,
              return_location_name: lead.return_location_name,
              return_notes: lead.return_notes,
              return_status: confirmed ? "confirmed" : lead.return_status,
              return_archived_at: lead.return_archived_at,
            };
          }) ?? current,
      );
      setReturnMasterId(null);
      setReturnCode("");
      setSelected(new Set());
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : "Couldn't bundle those returns.");
    } finally {
      setAttaching(false);
    }
  }

  const choosing = bundleMasterId !== null || returnMasterId !== null;
  const groups = returnGroups(items, person, brand, category, tag, returnMasterId, returnMasterId ? false : returnList === "archived");

  function returnIdOf(group: ReturnGroup) {
    return group.items.find((item) => item.return_id)?.return_id ?? null;
  }

  async function confirmReturn(group: ReturnGroup) {
    const returnId = returnIdOf(group);
    if (!returnId) {
      setReturnError("This return is not ready yet.");
      return;
    }
    setReturnPending("confirm");
    setReturnError(null);
    try {
      await setReturnStatus(returnId, "confirmed");
      setItems((current) => current?.map((item) => (item.return_id === returnId ? { ...item, return_status: "confirmed" } : item)) ?? current);
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : "Couldn't update that return.");
    } finally {
      setReturnPending(null);
    }
  }

  async function archiveGroup(group: ReturnGroup) {
    const returnId = returnIdOf(group);
    if (!returnId || !group.items.some((item) => item.return_status === "confirmed")) {
      setReturnError("Confirm the return before archiving it.");
      return;
    }
    setReturnPending("archive");
    setReturnError(null);
    try {
      await archiveReturn(returnId);
      const archivedAt = new Date().toISOString();
      setItems(
        (current) =>
          current?.map((item) =>
            item.return_id === returnId ? { ...item, return_status: "confirmed", return_archived_at: archivedAt } : item,
          ) ?? current,
      );
      setReturnSheetId(null);
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : "Couldn't archive that return.");
    } finally {
      setReturnPending(null);
    }
  }
  const returnSheet = groups.find((group) => group.id === returnSheetId) ?? null;
  const blurb =
    bundleMasterId
      ? "Choose the other colors and pieces."
      : returnMasterId
        ? "Choose the other returns that share this code."
        : screen === "outfits"
          ? "An outfit from what you already own."
          : screen === "orders"
            ? "Pieces on the way. Keep one to add it to the closet."
            : screen === "returns"
              ? returnList === "archived"
                ? "Confirmed returns you've archived."
                : "Pieces you're sending back."
              : screen === "wishlist"
                ? "Things you want."
                : screen === "inspo"
                  ? "Ideas to look for."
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
          {screen === "wishlist" || screen === "outfits" ? (
            <span className="h-10 w-10 shrink-0" />
          ) : (
            <button
              type="button"
              aria-label={screen === "inspo" ? "Add brief" : "Add item"}
              onClick={() => {
                if (screen === "inspo") {
                  setDraftWearer(defaultWearer(person, profile.displayName));
                  setDrafting(true);
                } else {
                  setCapturing(true);
                }
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      )}
      {screen === "inspo" ? null : (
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
        {choosing || screen === "outfits" ? null : <LayoutToggle view={view} onChange={setView} />}
      </div>
      )}
      {screen === "wishlist" ? (
        <div className="grid grid-cols-2 gap-2">
          <FilterSelect label="Season" value={season} options={uniqueValues((wishes ?? []).map((item) => item.season))} format={titleCase} onChange={setSeason} />
          <FilterSelect label="Purpose" value={purpose} options={uniqueValues((wishes ?? []).map((item) => item.purpose))} format={titleCase} onChange={setPurpose} />
        </div>
      ) : screen === "inspo" || screen === "outfits" ? null : (
        <div className="grid grid-cols-3 gap-2">
          <FilterSelect label="Brand" value={brand} options={brands} onChange={setBrand} />
          <FilterSelect label="Category" value={category} options={categories} onChange={setCategory} />
          <FilterSelect label="Tags" value={tag} options={tags} format={titleCase} onChange={setTag} />
        </div>
      )}
      {giftError ? <p className="text-sm text-alert">{giftError}</p> : null}
      {screen === "outfits" ? (
        <OutfitGenerator
          items={items}
          photos={photos}
          inspo={inspo}
          inspoError={inspoError}
          wearer={person === "all" ? null : person}
          defaultWearer={defaultWearer(person, profile.displayName)}
          onWorn={(updates) => {
            const byId = new Map(updates.map((row) => [row.id, row]));
            setItems(
              (current) =>
                current?.map((item) => {
                  const next = byId.get(item.id);
                  return next ? { ...item, wear_count: next.wear_count, last_worn_date: next.last_worn_date } : item;
                }) ?? current,
            );
          }}
        />
      ) : screen === "inspo" ? (
        <InspoList
          items={inspo}
          covers={inspoCovers}
          error={inspoError}
          drafting={drafting}
          title={draftTitle}
          draft={draft}
          wearer={draftWearer}
          creating={creating}
          onTitle={setDraftTitle}
          onDraft={setDraft}
          onWearer={setDraftWearer}
          onCreate={() => void createBrief()}
        />
      ) : screen === "wishlist" ? (
        <WishlistList
          items={wishes}
          error={wishError}
          view={view}
          person={person}
          season={season}
          purpose={purpose}
          onActions={setWishSheet}
        />
      ) : screen === "returns" ? (
        <>
          {returnMasterId ? null : (
            <div className="flex gap-2">
              {(["active", "archived"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={returnList === value}
                  onClick={() => {
                    setReturnList(value);
                    setReturnSheetId(null);
                    setReturnError(null);
                  }}
                  className={cn(
                    "h-10 rounded-full border px-4 text-sm",
                    returnList === value ? "border-gold bg-gold text-white" : "border-line bg-white text-ink",
                  )}
                >
                  {value === "active" ? "Active" : "Archived"}
                </button>
              ))}
            </div>
          )}
          {groups.length === 0 ? (
            <p className="py-10 text-sm text-ink/55">
              {screenCount === 0 ? (returnList === "archived" ? "Nothing archived." : "Nothing to return.") : "Nothing in this filter."}
            </p>
          ) : view === "card" || returnMasterId ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {groups.map((group) => {
                const lead = group.items[0];
                const body = (
                  <>
                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                      <FramedPhoto src={photos.get(lead.id)} crop={lead.photo_crop} />
                    </div>
                    <p className="mt-2 truncate text-sm text-ink">{returnTitle(group)}</p>
                    {group.items.length > 1 ? <p className="truncate text-xs text-ink/55">{group.items.map((item) => item.name).join(", ")}</p> : null}
                    <ReturnCaption item={lead} />
                  </>
                );
                const locked = group.id === returnMasterId;
                const checked = locked || selected.has(group.id);
                return (
                  <li key={group.id} className="relative">
                    {returnList === "archived" ? null : returnMasterId ? (
                      <SelectCircle
                        checked={checked}
                        locked={locked}
                        label={locked ? "This return" : checked ? `Remove ${returnTitle(group)}` : `Add ${returnTitle(group)}`}
                        onClick={locked ? undefined : () => toggleSelected(group.id)}
                      />
                    ) : (
                      <SelectCircle
                        checked={false}
                        label={`Actions for ${returnTitle(group)}`}
                        onClick={() => {
                          setReturnError(null);
                          setReturnSheetId(group.id);
                        }}
                      />
                    )}
                    {returnMasterId ? <div>{body}</div> : <Link href={`/closet/${lead.id}`} className="block">{body}</Link>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {groups.map((group) => {
                const lead = group.items[0];
                return (
                  <li key={group.id} className="relative">
                    {returnList === "archived" ? null : (
                      <SelectCircle
                        checked={false}
                        label={`Actions for ${returnTitle(group)}`}
                        onClick={() => {
                          setReturnError(null);
                          setReturnSheetId(group.id);
                        }}
                      />
                    )}
                    <Link href={`/closet/${lead.id}`} className={cn("flex items-center gap-3 py-3", returnList === "archived" ? "" : "pr-8")}>
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                        <FramedPhoto src={photos.get(lead.id)} crop={lead.photo_crop} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm text-ink">{returnTitle(group)}</p>
                        {group.items.length > 1 ? <p className="truncate text-xs text-ink/55">{group.items.map((item) => item.name).join(", ")}</p> : null}
                        <ReturnListCaption group={group} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : shown.length === 0 ? (
        <p className="py-10 text-sm text-ink/55">
          {screenCount === 0
            ? screen === "orders"
              ? "Nothing on order."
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
      {wishSheet ? (
        <ActionSheet
          name={wishSheet.name}
          hidden={wishSheet.gift_hidden}
          onClose={() => setWishSheet(null)}
          onHide={hideWishSheet}
        />
      ) : null}
      {sheetItem ? (
        <ActionSheet
          name={sheetItem.name}
          hidden={sheetItem.gift_hidden}
          onClose={() => setSheetItem(null)}
          onBundle={startBundle}
          onHide={hideSheetItem}
        />
      ) : null}
      {returnSheet ? (
        <ActionSheet
          name={returnTitle(returnSheet)}
          hidden={false}
          pending={returnPending}
          error={returnError}
          onClose={() => {
            if (returnPending) return;
            setReturnSheetId(null);
            setReturnError(null);
          }}
          onConfirm={returnSheet.items.some((item) => item.return_status === "confirmed") ? undefined : () => void confirmReturn(returnSheet)}
          onArchive={
            returnSheet.items.some((item) => item.return_status === "confirmed") && !returnSheet.items.some((item) => item.return_archived_at)
              ? () => void archiveGroup(returnSheet)
              : undefined
          }
          onBundle={startReturnBundle}
        />
      ) : null}
      {choosing ? (
        <div className="dock-above fixed inset-x-0 z-50 border-t border-line bg-white px-4 py-3 lg:left-[12.5rem]">
          {bundleError || giftError ? (
            <p className="mx-auto mb-2 max-w-5xl text-sm text-alert">{bundleError || giftError}</p>
          ) : null}
          {returnMasterId ? (
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setReturnMasterId(null);
                  setReturnCode("");
                  setSelected(new Set());
                  setBundleError(null);
                }}
                className="text-sm text-gold-ink"
              >
                Cancel
              </button>
              <input
                value={returnCode}
                onChange={(event) => setReturnCode(event.target.value)}
                placeholder="Return code"
                aria-label="Return code"
                className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-sm text-ink"
              />
              <button
                type="button"
                disabled={selected.size === 0 || attaching || !returnCode.trim()}
                onClick={() => void attachReturns()}
                className="h-11 rounded-full bg-gold px-5 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
              >
                {attaching ? "Bundling…" : "Bundle"}
              </button>
            </div>
          ) : (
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
          )}
        </div>
      ) : null}
    </div>
  );
}
