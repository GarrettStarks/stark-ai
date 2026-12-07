"use client";

import { useState } from "react";
import { saveClosetDetails, type ClosetDetails } from "@/lib/closet";

const INPUTS: { key: keyof ClosetDetails; label: string; kind?: "date" | "decimal" | "number" | "tags" }[] = [
  { key: "name", label: "Name" },
  { key: "brand", label: "Brand" },
  { key: "category", label: "Category" },
  { key: "subcategory", label: "Type" },
  { key: "color", label: "Color" },
  { key: "material", label: "Material" },
  { key: "hardware_color", label: "Hardware" },
  { key: "size_label", label: "Size" },
  { key: "retailer", label: "Retailer" },
  { key: "order_number", label: "Order number" },
  { key: "purchase_date", label: "Purchased", kind: "date" },
  { key: "return_by", label: "Return by", kind: "date" },
  { key: "quantity", label: "Quantity", kind: "number" },
  { key: "price_paid", label: "Cost", kind: "decimal" },
  { key: "retail_value", label: "Est value", kind: "decimal" },
  { key: "product_url", label: "Product link" },
  { key: "occasion", label: "Occasion" },
  { key: "notes", label: "Notes" },
  { key: "tags", label: "Tags", kind: "tags" },
];

const EMPTY: ClosetDetails = {
  name: "",
  brand: "",
  category: "",
  subcategory: "",
  color: "",
  material: "",
  hardware_color: "",
  size_label: "",
  retailer: "",
  order_number: "",
  purchase_date: "",
  return_by: "",
  quantity: "1",
  price_paid: "",
  retail_value: "",
  product_url: "",
  occasion: "",
  notes: "",
  tags: "",
};

export function ClosetManualForm({ id, onSaved }: { id: string; onSaved: () => void }) {
  const [details, setDetails] = useState<ClosetDetails>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveClosetDetails(id, details);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save those details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {INPUTS.map((field) => (
        <label key={field.key} className="block">
          <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">{field.label}</span>
          <input
            value={details[field.key]}
            type={field.kind === "date" ? "date" : "text"}
            inputMode={field.kind === "decimal" ? "decimal" : field.kind === "number" ? "numeric" : undefined}
            placeholder={field.kind === "tags" ? "Winter, Cozy" : undefined}
            onChange={(event) => setDetails((current) => ({ ...current, [field.key]: event.target.value }))}
            className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
          />
        </label>
      ))}
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="h-12 rounded-full bg-gold text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
      >
        {saving ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}
