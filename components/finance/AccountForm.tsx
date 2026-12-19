"use client";

import { useState, type FormEvent } from "react";
import { GoldButton } from "@/components/auth/AuthChrome";
import { Notice } from "@/components/hud/HudFrame";
import {
  ASSET_CATEGORIES,
  ASSETS_OWNED_CATEGORIES,
  LIABILITY_CATEGORIES,
  createAccount,
  type AccountKind,
  type FinanceAccount,
} from "@/lib/finance";

export function AccountForm({
  kind,
  onCreated,
  onCancel,
}: {
  kind: AccountKind;
  onCreated: (account: FinanceAccount) => void;
  onCancel: () => void;
}) {
  const categories = kind === "asset" ? ASSET_CATEGORIES.filter((c) => !ASSETS_OWNED_CATEGORIES.has(c.id)) : LIABILITY_CATEGORIES;
  const [category, setCategory] = useState<string>(categories[0]?.id ?? "other");
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const amount = Number(value.replace(/[$,\s]/g, ""));
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid amount.");
      const account = await createAccount({
        kind,
        category,
        name,
        subtitle: subtitle || null,
        currentValue: amount,
      });
      onCreated(account);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save account.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm">
      <header className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">New {kind}</p>
          <h2 className="font-display text-2xl text-ink">Add account</h2>
        </div>
        <button type="button" onClick={onCancel} className="text-sm text-ink/50">
          Cancel
        </button>
      </header>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Category</span>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none focus:border-gold"
        >
          {categories.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={120}
          placeholder={kind === "asset" ? "Fidelity Joint Cash" : "Auto loan"}
          className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Note (optional)</span>
        <input
          value={subtitle}
          onChange={(event) => setSubtitle(event.target.value)}
          maxLength={200}
          placeholder="Account nickname or details"
          className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Current value</span>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          required
          inputMode="decimal"
          placeholder="0.00"
          className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        />
      </label>

      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save account"}
      </GoldButton>
    </form>
  );
}
