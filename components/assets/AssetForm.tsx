"use client";

import { useState, type FormEvent } from "react";
import { GoldButton } from "@/components/auth/AuthChrome";
import { Notice } from "@/components/hud/HudFrame";
import { createAsset, typeForKind, updateAsset, type Asset, type AssetKind } from "@/lib/assets";
import { syncAssetAccounts } from "@/lib/finance";

const FIELD =
  "h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold";

export function AssetForm({
  kind,
  asset,
  onCancel,
  onSaved,
}: {
  kind: AssetKind;
  asset?: Asset;
  onCancel: () => void;
  onSaved: (asset: Asset) => void;
}) {
  const [name, setName] = useState(asset?.name ?? "");
  const [make, setMake] = useState(asset?.make ?? "");
  const [model, setModel] = useState(asset?.model ?? "");
  const [year, setYear] = useState(asset?.year ? String(asset.year) : "");
  const [vin, setVin] = useState(asset?.vinOrSerial ?? "");
  const [owner, setOwner] = useState(asset?.owner ?? "");
  const [address, setAddress] = useState(asset?.address ?? "");
  const [purchaseDate, setPurchaseDate] = useState(asset?.purchaseDate ?? "");
  const [purchasePrice, setPurchasePrice] = useState(asset?.purchasePrice != null ? String(asset.purchasePrice) : "");
  const [marketValue, setMarketValue] = useState(
    asset?.estimatedMarketValue != null ? String(asset.estimatedMarketValue) : "",
  );
  const [notes, setNotes] = useState(asset?.notes ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const yearNumber = year.trim() ? Number(year) : null;
      const price = purchasePrice.trim() ? Number(purchasePrice.replace(/[$,\s]/g, "")) : null;
      const value = marketValue.trim() ? Number(marketValue.replace(/[$,\s]/g, "")) : null;
      if (year.trim() && (!Number.isFinite(yearNumber) || (yearNumber ?? 0) < 1900)) {
        throw new Error("Enter a valid year.");
      }
      if (purchasePrice.trim() && (!Number.isFinite(price) || (price ?? 0) < 0)) {
        throw new Error("Enter a valid purchase price.");
      }
      if (marketValue.trim() && (!Number.isFinite(value) || (value ?? 0) < 0)) {
        throw new Error("Enter a valid market value.");
      }
      const payload = {
        name,
        assetType: asset?.assetType ?? typeForKind(kind),
        make: make || null,
        model: model || null,
        year: yearNumber,
        vinOrSerial: vin || null,
        owner: owner || null,
        address: address || null,
        purchaseDate: purchaseDate || null,
        purchasePrice: price,
        estimatedMarketValue: value,
        notes: notes || null,
      };
      const saved = asset ? await updateAsset(asset.id, payload) : await createAsset(payload);
      if (!asset && payload.estimatedMarketValue != null) await syncAssetAccounts();
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save asset.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm">
      <header className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">{asset ? "Edit" : "New"}</p>
          <h2 className="font-display text-2xl text-ink">{asset ? asset.name : "Add item"}</h2>
        </div>
        <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center px-1 text-sm text-ink/50">
          Cancel
        </button>
      </header>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} className={FIELD} />
      </label>

      {kind !== "property" ? (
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
      ) : (
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Address</span>
          <input value={address} onChange={(event) => setAddress(event.target.value)} className={FIELD} />
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {kind !== "property" ? (
          <label className="block">
            <span className="mb-1.5 block text-xs text-ink/50">Year</span>
            <input value={year} onChange={(event) => setYear(event.target.value)} inputMode="numeric" className={FIELD} />
          </label>
        ) : null}
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">{kind === "vehicles" ? "VIN" : "Serial"}</span>
          <input value={vin} onChange={(event) => setVin(event.target.value)} className={FIELD} />
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-xs text-ink/50">Owner</span>
        <input value={owner} onChange={(event) => setOwner(event.target.value)} className={FIELD} />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Purchased</span>
          <input type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} className={FIELD} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Purchase price</span>
          <input
            value={purchasePrice}
            onChange={(event) => setPurchasePrice(event.target.value)}
            inputMode="decimal"
            className={FIELD}
          />
        </label>
      </div>

      {!asset ? (
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/50">Estimated market value</span>
          <input
            value={marketValue}
            onChange={(event) => setMarketValue(event.target.value)}
            inputMode="decimal"
            className={FIELD}
          />
        </label>
      ) : null}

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
