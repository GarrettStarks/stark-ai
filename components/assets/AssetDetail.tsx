"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AssetForm } from "@/components/assets/AssetForm";
import { GoldButton } from "@/components/auth/AuthChrome";
import { Notice } from "@/components/hud/HudFrame";
import {
  addMaintenanceRecord,
  addMaintenanceTask,
  addWishlistItem,
  completeMaintenanceTask,
  kindForType,
  loadAssetDetail,
  logAssetValue,
  logMileage,
  mileageUnit,
  realizedDepreciation,
  setWishlistStatus,
  updateAsset,
  type AssetDetail as AssetDetailData,
  type MaintenanceTask,
} from "@/lib/assets";
import { chicagoToday, formatDay } from "@/lib/dates";
import { formatUsd, syncAssetAccounts } from "@/lib/finance";

const FIELD =
  "h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold";

export function AssetDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<AssetDetailData | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const next = await loadAssetDetail(id);
      if (!next) {
        setMissing(true);
        setDetail(null);
        return;
      }
      setMissing(false);
      setDetail(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this asset.");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (missing) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        <Link href="/assets" className="inline-flex min-h-11 items-center text-sm text-ink/50">
          ← Assets
        </Link>
        <p className="text-sm text-ink/50">That item is not in Assets.</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        {error ? <Notice>{error}</Notice> : <p className="text-sm text-ink/50">Loading asset…</p>}
      </div>
    );
  }

  const { asset } = detail;
  const kind = kindForType(asset.assetType);
  const depreciation = realizedDepreciation(asset);
  const unit = mileageUnit(asset);
  const openTasks = detail.tasks.filter((task) => task.status === "open");
  const showMileage = kind === "vehicles";
  const showWishlist = kind === "vehicles" || detail.wishlist.length > 0;
  const backHref = kind === "vehicles" ? "/assets" : `/assets?screen=${kind}`;

  async function refreshAfterValue() {
    await syncAssetAccounts();
    await load();
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <Link href={backHref} className="inline-flex min-h-11 items-center text-sm text-ink/50">
        ← Assets
      </Link>

      {error ? <Notice>{error}</Notice> : null}

      {editing ? (
        <AssetForm
          kind={kind}
          asset={asset}
          onCancel={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await load();
          }}
        />
      ) : (
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">
              {kind === "vehicles" ? "Vehicle" : kind === "property" ? "Property" : "Personal item"}
            </p>
            <h1 className="font-display text-3xl break-words text-ink">{asset.name}</h1>
            <p className="mt-1 text-sm text-ink/50">
              {[asset.year, asset.make, asset.model, asset.owner, asset.address].filter(Boolean).join(" · ") || "No details yet"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-gold-ink"
          >
            Edit
          </button>
        </header>
      )}

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Value</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Market value" value={asset.estimatedMarketValue != null ? formatUsd(asset.estimatedMarketValue) : "—"} />
          <Stat label="Purchase price" value={asset.purchasePrice != null ? formatUsd(asset.purchasePrice) : "—"} />
          <div className="col-span-2 sm:col-span-1">
            <Stat
              label="Realized depreciation"
              value={
                depreciation
                  ? `${depreciation.amount >= 0 ? "" : "+"}${formatUsd(Math.abs(depreciation.amount))} · ${Math.abs(depreciation.percent)}%`
                  : "—"
              }
            />
          </div>
        </div>
        {depreciation?.annualized != null ? (
          <p className="mt-3 text-xs text-ink/45">
            About {formatUsd(Math.abs(depreciation.annualized))} per year
            {asset.purchaseDate ? ` since ${formatDay(asset.purchaseDate)}` : ""}
          </p>
        ) : (
          <p className="mt-3 text-xs text-ink/45">Add a purchase price and market value to calculate depreciation.</p>
        )}
        <Composer action="Update value">
          {(close) => (
            <ValueForm
              current={asset.estimatedMarketValue}
              onSave={async (value) => {
                await logAssetValue(asset.id, value);
                await refreshAfterValue();
                close();
              }}
            />
          )}
        </Composer>
        {detail.valueLogs.length ? (
          <ul className="mt-3 divide-y divide-line">
            {detail.valueLogs.slice(0, 6).map((log) => (
              <li key={log.id} className="flex min-h-11 items-center justify-between py-2 text-sm">
                <span className="text-ink/50">{formatDay(log.loggedOn)}</span>
                <span>{formatUsd(log.estimatedMarketValue)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {showMileage ? (
        <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Mileage</p>
          <p className="mt-2 font-display text-3xl text-ink">
            {asset.currentMileageOrHours != null ? asset.currentMileageOrHours.toLocaleString() : "—"}{" "}
            <span className="text-lg text-ink/45">{unit}</span>
          </p>
          {asset.mileageRecordedAt ? (
            <p className="text-xs text-ink/45">Recorded {formatDay(asset.mileageRecordedAt)}</p>
          ) : null}
          <Composer action="Log mileage">
            {(close) => (
              <MileageForm
                unit={unit}
                onSave={async (reading, day, notes) => {
                  await logMileage(asset.id, reading, day, notes);
                  await load();
                  close();
                }}
              />
            )}
          </Composer>
          {detail.mileageLogs.length ? (
            <ul className="mt-3 divide-y divide-line">
              {detail.mileageLogs.slice(0, 8).map((log) => (
                <li key={log.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-ink/50">
                    {formatDay(log.recordedOn)}
                    {log.notes ? ` · ${log.notes}` : ""}
                  </span>
                  <span className="shrink-0">
                    {log.mileageOrHours.toLocaleString()} {unit}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">
          {kind === "property" ? "Home maintenance" : "Maintenance"}
        </p>
        {openTasks.length === 0 ? (
          <p className="mt-3 text-sm text-ink/50">No open tasks.</p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {openTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                unit={unit}
                onComplete={async () => {
                  await completeMaintenanceTask(task, {
                    mileageOrHours: asset.currentMileageOrHours,
                  });
                  await load();
                }}
              />
            ))}
          </ul>
        )}
        <Composer action="Add task">
          {(close) => (
            <TaskForm
              showMileage={showMileage}
              unit={unit}
              onSave={async (title, notes, dueMileage) => {
                await addMaintenanceTask({
                  assetId: asset.id,
                  title,
                  notes,
                  dueMileageOrHours: dueMileage,
                  category: kind === "property" ? "home" : "maintenance",
                });
                await load();
                close();
              }}
            />
          )}
        </Composer>
      </section>

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Service history</p>
        {detail.records.length === 0 ? (
          <p className="mt-3 text-sm text-ink/50">No service records yet.</p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {detail.records.map((record) => (
              <li key={record.id} className="py-3">
                <div className="flex justify-between gap-3">
                  <p className="min-w-0 text-sm text-ink">{record.serviceType}</p>
                  <p className="shrink-0 text-xs text-ink/45">{formatDay(record.serviceDate)}</p>
                </div>
                <p className="text-xs text-ink/45">
                  {[
                    record.mileageOrHours != null ? `${record.mileageOrHours.toLocaleString()} ${unit}` : null,
                    record.costUsd != null ? formatUsd(record.costUsd) : null,
                    record.vendor,
                    record.nextDueMileageOrHours != null
                      ? `next ${record.nextDueMileageOrHours.toLocaleString()} ${unit}`
                      : null,
                    record.nextDueDate ? `next ${formatDay(record.nextDueDate)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {record.notes ? <p className="mt-1 line-clamp-3 text-sm text-ink/60">{record.notes}</p> : null}
              </li>
            ))}
          </ul>
        )}
        <Composer action="Log service">
          {(close) => (
            <ServiceForm
              showMileage={showMileage}
              unit={unit}
              currentMileage={asset.currentMileageOrHours}
              onSave={async (input) => {
                await addMaintenanceRecord({ assetId: asset.id, ...input });
                await load();
                close();
              }}
            />
          )}
        </Composer>
      </section>

      {showWishlist ? (
        <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Wishlist</p>
          {detail.wishlist.filter((item) => item.status === "wanted").length === 0 ? (
            <p className="mt-3 text-sm text-ink/50">No wanted upgrades.</p>
          ) : (
            <ul className="mt-1 divide-y divide-line">
              {detail.wishlist
                .filter((item) => item.status === "wanted")
                .map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm text-ink">{item.name}</p>
                      {item.notes ? <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink/50">{item.notes}</p> : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => void setWishlistStatus(item.id, "bought").then(load)}
                      className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-gold-ink"
                    >
                      Bought
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <Composer action="Add wishlist item">
            {(close) => (
              <WishForm
                onSave={async (name, notes) => {
                  await addWishlistItem({ assetId: asset.id, name, notes });
                  await load();
                  close();
                }}
              />
            )}
          </Composer>
        </section>
      ) : null}

      {asset.notes ? (
        <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Notes</p>
          <p className="mt-2 text-sm leading-relaxed text-ink/70">{asset.notes}</p>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => {
          if (!window.confirm(`Archive ${asset.name}?`)) return;
          void updateAsset(asset.id, { active: false })
            .then(() => syncAssetAccounts())
            .then(() => {
              window.location.href = backHref;
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not archive."));
        }}
        className="inline-flex min-h-11 items-center self-start text-sm text-ink/40"
      >
        Archive
      </button>
    </div>
  );
}

function Composer({ action, children }: { action: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex h-11 w-full items-center justify-center rounded-xl border border-dashed border-gold/50 bg-sand/40 text-sm text-gold-ink"
      >
        {action}
      </button>
    );
  }
  return (
    <div className="mt-4">
      {children(() => setOpen(false))}
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-1 flex h-11 w-full items-center justify-center text-sm text-ink/50"
      >
        Cancel
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-ink/45">{label}</p>
      <p className="mt-1 text-sm text-ink">{value}</p>
    </div>
  );
}

function ValueForm({ current, onSave }: { current: number | null; onSave: (value: number) => Promise<void> }) {
  const [value, setValue] = useState(current != null ? String(current) : "");
  useEffect(() => {
    setValue(current != null ? String(current) : "");
  }, [current]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const amount = Number(value.replace(/[$,\s]/g, ""));
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid market value.");
      await onSave(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save value.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        inputMode="decimal"
        placeholder="Update market value"
        className={FIELD}
      />
      <GoldButton type="submit" disabled={pending} className="sm:w-40">
        {pending ? "Saving…" : "Save value"}
      </GoldButton>
      {error ? <Notice>{error}</Notice> : null}
    </form>
  );
}

function MileageForm({
  unit,
  onSave,
}: {
  unit: string;
  onSave: (reading: number, day: string, notes: string | null) => Promise<void>;
}) {
  const [reading, setReading] = useState("");
  const [day, setDay] = useState(chicagoToday());
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const amount = Number(reading.replace(/[,\s]/g, ""));
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a valid reading.");
      await onSave(amount, day, notes || null);
      setReading("");
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save mileage.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          value={reading}
          onChange={(event) => setReading(event.target.value)}
          inputMode="decimal"
          placeholder={`Current ${unit}`}
          className={FIELD}
        />
        <input type="date" value={day} onChange={(event) => setDay(event.target.value)} className={FIELD} />
      </div>
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Note (optional)" className={FIELD} />
      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Log mileage"}
      </GoldButton>
    </form>
  );
}

function TaskRow({
  task,
  unit,
  onComplete,
}: {
  task: MaintenanceTask;
  unit: string;
  onComplete: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm text-ink">{task.title}</p>
        <p className="line-clamp-2 text-xs text-ink/45">
          {[
            task.priority === "high" ? "High" : null,
            task.dueMileageOrHours != null ? `Due at ${task.dueMileageOrHours.toLocaleString()} ${unit}` : null,
            task.dueDate ? formatDay(task.dueDate) : null,
            task.notes,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setPending(true);
          void onComplete().finally(() => setPending(false));
        }}
        className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-gold-ink disabled:opacity-50"
      >
        {pending ? "Saving…" : "Done"}
      </button>
    </li>
  );
}

function TaskForm({
  showMileage,
  unit,
  onSave,
}: {
  showMileage: boolean;
  unit: string;
  onSave: (title: string, notes: string | null, dueMileage: number | null) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [due, setDue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const dueMileage = due.trim() ? Number(due.replace(/[,\s]/g, "")) : null;
      if (due.trim() && (!Number.isFinite(dueMileage) || (dueMileage ?? 0) < 0)) throw new Error("Enter a valid due reading.");
      await onSave(title, notes || null, dueMileage);
      setTitle("");
      setNotes("");
      setDue("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add task.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="Add a task" className={FIELD} />
      {showMileage ? (
        <input
          value={due}
          onChange={(event) => setDue(event.target.value)}
          inputMode="decimal"
          placeholder={`Due at ${unit} (optional)`}
          className={FIELD}
        />
      ) : null}
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Note (optional)" className={FIELD} />
      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add task"}
      </GoldButton>
    </form>
  );
}

function ServiceForm({
  showMileage,
  unit,
  currentMileage,
  onSave,
}: {
  showMileage: boolean;
  unit: string;
  currentMileage: number | null;
  onSave: (input: {
    serviceType: string;
    serviceDate: string;
    mileageOrHours: number | null;
    costUsd: number | null;
    vendor: string | null;
    notes: string | null;
  }) => Promise<void>;
}) {
  const [serviceType, setServiceType] = useState("");
  const [day, setDay] = useState(chicagoToday());
  const [mileage, setMileage] = useState(currentMileage != null ? String(currentMileage) : "");
  useEffect(() => {
    setMileage(currentMileage != null ? String(currentMileage) : "");
  }, [currentMileage]);
  const [cost, setCost] = useState("");
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const mileageValue = mileage.trim() ? Number(mileage.replace(/[,\s]/g, "")) : null;
      const costValue = cost.trim() ? Number(cost.replace(/[$,\s]/g, "")) : null;
      if (mileage.trim() && (!Number.isFinite(mileageValue) || (mileageValue ?? 0) < 0)) {
        throw new Error("Enter a valid reading.");
      }
      if (cost.trim() && (!Number.isFinite(costValue) || (costValue ?? 0) < 0)) throw new Error("Enter a valid cost.");
      await onSave({
        serviceType,
        serviceDate: day,
        mileageOrHours: showMileage ? mileageValue : null,
        costUsd: costValue,
        vendor: vendor || null,
        notes: notes || null,
      });
      setServiceType("");
      setCost("");
      setVendor("");
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save service.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <input
        value={serviceType}
        onChange={(event) => setServiceType(event.target.value)}
        required
        placeholder="Log a service"
        className={FIELD}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <input type="date" value={day} onChange={(event) => setDay(event.target.value)} className={FIELD} />
        {showMileage ? (
          <input
            value={mileage}
            onChange={(event) => setMileage(event.target.value)}
            inputMode="decimal"
            placeholder={unit}
            className={FIELD}
          />
        ) : (
          <input value={cost} onChange={(event) => setCost(event.target.value)} inputMode="decimal" placeholder="Cost" className={FIELD} />
        )}
      </div>
      {showMileage ? (
        <input value={cost} onChange={(event) => setCost(event.target.value)} inputMode="decimal" placeholder="Cost (optional)" className={FIELD} />
      ) : null}
      <input value={vendor} onChange={(event) => setVendor(event.target.value)} placeholder="Vendor (optional)" className={FIELD} />
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Note (optional)" className={FIELD} />
      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add service"}
      </GoldButton>
    </form>
  );
}

function WishForm({ onSave }: { onSave: (name: string, notes: string | null) => Promise<void> }) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onSave(name, notes || null);
      setName("");
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <input value={name} onChange={(event) => setName(event.target.value)} required placeholder="Add a wishlist item" className={FIELD} />
      <input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Note (optional)" className={FIELD} />
      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add to wishlist"}
      </GoldButton>
    </form>
  );
}
