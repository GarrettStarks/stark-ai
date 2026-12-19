"use client";

import { useState, type FormEvent } from "react";
import { GoldButton } from "@/components/auth/AuthChrome";
import { Notice } from "@/components/hud/HudFrame";
import type { AssetType } from "@/lib/assets";
import { createPlan, updatePlan, type AssetPlan } from "@/lib/assetPlans";

const FIELD =
  "h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold";

const TYPES: { id: AssetType; label: string }[] = [
  { id: "vehicle", label: "Vehicle" },
  { id: "home", label: "Property" },
  { id: "other", label: "Personal item" },
];

export function PlanForm({
  plan,
  onCancel,
  onSaved,
}: {
  plan?: AssetPlan;
  onCancel: () => void;
  onSaved: (plan: AssetPlan) => void;
}) {
  const [name, setName] = useState(plan?.name ?? "");
  const [assetType, setAssetType] = useState<AssetType>(plan?.assetType ?? "other");
  const [make, setMake] = useState(plan?.make ?? "");
  const [model, setModel] = useState(plan?.model ?? "");
  const [targetPrice, setTargetPrice] = useState(plan?.targetPrice != null ? String(plan.targetPrice) : "");
  const [targetDate, setTargetDate] = useState(plan?.targetDate ?? "");
  const [acquisitionPlan, setAcquisitionPlan] = useState(plan?.acquisitionPlan ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const price = targetPrice.trim() ? Number(targetPrice.replace(/[$,\s]/g, "")) : null;
      if (targetPrice.trim() && (!Number.isFinite(price) || (price ?? 0) < 0)) {
        throw new Error("Enter a valid target price.");
      }
      const payload = {
        name,
        assetType,
        make: make || null,
        model: model || null,
        targetPrice: price,
        targetDate: targetDate || null,
        acquisitionPlan: acquisitionPlan || null,
        notes: notes || null,
      };
      const saved = plan ? await updatePlan(plan.id, payload) : await createPlan(payload);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save plan.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm">
      <header className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">{plan ? "Edit" : "New"}</p>
          <h2 className="font-display text-2xl text-ink">{plan ? plan.name : "Add plan"}</h2>
        </div>
        <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center px-1 text-sm text-ink/50">
          Cancel
        </button>
      </header>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} className={FIELD} />
      </label>

      <fieldset>
        <legend className="mb-1.5 text-xs text-ink/50">Type</legend>
        <div className="flex flex-wrap gap-2">
          {TYPES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAssetType(item.id)}
              className={`h-10 rounded-full border px-3 text-sm ${
                assetType === item.id ? "border-gold bg-sand text-gold-ink" : "border-line text-ink/55"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Make</span>
          <input value={make} onChange={(event) => setMake(event.target.value)} className={FIELD} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Model</span>
          <input value={model} onChange={(event) => setModel(event.target.value)} className={FIELD} />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Target price</span>
          <input
            value={targetPrice}
            onChange={(event) => setTargetPrice(event.target.value)}
            inputMode="decimal"
            className={FIELD}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Target date</span>
          <input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} className={FIELD} />
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">How to get there</span>
        <textarea
          value={acquisitionPlan}
          onChange={(event) => setAcquisitionPlan(event.target.value)}
          rows={4}
          placeholder="Income, savings, timing, and the path to purchase."
          className="w-full rounded-xl border border-transparent bg-sand px-4 py-3 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Notes</span>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          className="w-full rounded-xl border border-transparent bg-sand px-4 py-3 text-base text-ink outline-none focus:border-gold"
        />
      </label>

      {error ? <Notice>{error}</Notice> : null}
      <div className="sticky bottom-[calc(var(--dock-height)+0.5rem)] z-10 -mx-4 border-t border-line bg-white/95 px-4 py-3 backdrop-blur-md lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <GoldButton type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </GoldButton>
      </div>
    </form>
  );
}
