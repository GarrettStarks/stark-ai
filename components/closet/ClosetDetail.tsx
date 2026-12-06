"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getClosetItem, resolvePhoto, type ClosetItem } from "@/lib/closet";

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
  const [item, setItem] = useState<ClosetItem | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancel = false;
    getClosetItem(id)
      .then(async (next) => {
        if (cancel) return;
        if (!next) {
          setMissing(true);
          return;
        }
        setItem(next);
        setPhoto(await resolvePhoto(next.photo_url));
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load that item.");
      });
    return () => {
      cancel = true;
    };
  }, [id]);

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

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-6">
      <Link href="/closet" className="self-start text-sm text-gold-ink">
        Closet
      </Link>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {photo ? (
          <img src={photo} alt="" referrerPolicy="no-referrer" className="aspect-square w-full object-contain" />
        ) : (
          <div className="flex aspect-square items-center justify-center text-sm text-ink/35">No photo</div>
        )}
      </div>
      <div>
        <h1 className="font-display text-3xl text-ink">{item.name}</h1>
        <p className="mt-1 text-sm text-ink/55">
          {item.belongs_to} · {item.status}
        </p>
      </div>
      {waiting ? <p className="text-sm leading-relaxed text-ink/60">Details will be added after the photo is reviewed.</p> : null}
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
