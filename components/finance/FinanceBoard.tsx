"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AccountForm } from "@/components/finance/AccountForm";
import { NetWorthChart } from "@/components/finance/NetWorthChart";
import { Notice } from "@/components/hud/HudFrame";
import { cn } from "@/lib/cn";
import {
  archiveAccount,
  buildNetWorthSeries,
  changeForRange,
  ensureDailyLog,
  formatSignedUsd,
  formatUsd,
  groupByCategory,
  listAccountValues,
  listAccounts,
  isSyncedAccount,
  rangeStart,
  syncAssetAccounts,
  syncClosetAccount,
  totalsFromAccounts,
  updateAccount,
  type AccountKind,
  type ChartRange,
  type FinanceAccount,
  type NetWorthPoint,
} from "@/lib/finance";

type Screen = "overview" | "assets" | "liabilities" | "add-asset" | "add-liability";

export function FinanceBoard({ initialScreen = "overview" }: { initialScreen?: Screen }) {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [series, setSeries] = useState<NetWorthPoint[]>([]);
  const [range, setRange] = useState<ChartRange>("1M");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      await syncClosetAccount();
      await syncAssetAccounts();
      const nextAccounts = await listAccounts();
      await ensureDailyLog(nextAccounts);
      const from = rangeStart(range);
      // Pull enough history for carry-forward into the selected window.
      const historyFrom = from ? rangeStart("1Y") : null;
      const values = await listAccountValues(historyFrom ?? undefined);
      setAccounts(nextAccounts);
      setSeries(buildNetWorthSeries(nextAccounts, values, range));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load finance.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  function openScreen(next: Screen) {
    setScreen(next);
    const path =
      next === "overview"
        ? "/finance"
        : next === "assets"
          ? "/finance?screen=assets"
          : next === "liabilities"
            ? "/finance?screen=liabilities"
            : next === "add-asset"
              ? "/finance?screen=add-asset"
              : "/finance?screen=add-liability";
    if (`${window.location.pathname}${window.location.search}` !== path) {
      window.history.replaceState(window.history.state, "", path);
    }
  }

  const totals = useMemo(() => totalsFromAccounts(accounts), [accounts]);
  const change = useMemo(() => changeForRange(series, "netWorth"), [series]);
  const assetBuckets = useMemo(() => groupByCategory(accounts, "asset"), [accounts]);
  const liabilityBuckets = useMemo(() => groupByCategory(accounts, "liability"), [accounts]);
  const assetShare = totals.assets + totals.liabilities > 0 ? totals.assets / (totals.assets + totals.liabilities) : 1;

  async function onRefresh() {
    await load({ quiet: true });
  }

  async function saveEdit(account: FinanceAccount) {
    const amount = Number(editValue.replace(/[$,\s]/g, ""));
    if (!Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid amount.");
      return;
    }
    try {
      await updateAccount(account.id, { currentValue: amount });
      setEditingId(null);
      await load({ quiet: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update.");
    }
  }

  async function removeAccount(account: FinanceAccount) {
    if (isSyncedAccount(account)) return;
    if (!window.confirm(`Archive ${account.name}?`)) return;
    try {
      await archiveAccount(account.id);
      await load({ quiet: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive.");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        <p className="text-sm text-ink/50">Loading net worth…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 lg:px-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">Finance</p>
          <h1 className="font-display text-3xl text-ink">
            {screen === "assets" || screen === "add-asset"
              ? "Assets"
              : screen === "liabilities" || screen === "add-liability"
                ? "Liabilities"
                : "Net worth"}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={refreshing}
          className="rounded-full border border-line px-3 py-1.5 text-xs text-ink/60 disabled:opacity-50"
          aria-label="Refresh balances"
        >
          {refreshing ? "Syncing…" : "Refresh"}
        </button>
      </header>

      {error ? <Notice>{error}</Notice> : null}

      {screen === "add-asset" || screen === "add-liability" ? (
        <AccountForm
          kind={screen === "add-asset" ? "asset" : "liability"}
          onCancel={() => openScreen(screen === "add-asset" ? "assets" : "liabilities")}
          onCreated={async () => {
            await load({ quiet: true });
            openScreen(screen === "add-asset" ? "assets" : "liabilities");
          }}
        />
      ) : null}

      {screen === "overview" ? (
        <>
          <section className="flex flex-col items-center gap-1 text-center">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">Net worth</p>
            <p className="font-display text-4xl tracking-tight text-ink sm:text-5xl">{formatUsd(totals.netWorth)}</p>
            <p className={cn("text-sm", change.amount < 0 ? "text-alert" : "text-ink/55")}>
              {formatSignedUsd(change.amount)}
              {change.percent !== 0 ? ` (${change.percent > 0 ? "+" : ""}${change.percent}%)` : ""} · {rangeLabel(range)}
            </p>
          </section>

          <NetWorthChart series={series} range={range} onRange={setRange} />

          <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
            <div className="grid grid-cols-2 gap-4">
              <button type="button" onClick={() => openScreen("assets")} className="text-left">
                <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Assets</p>
                <p className="mt-1 text-xl text-ink">{formatUsd(totals.assets)}</p>
              </button>
              <button type="button" onClick={() => openScreen("liabilities")} className="text-left">
                <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Liabilities</p>
                <p className="mt-1 text-xl text-ink">{formatUsd(totals.liabilities)}</p>
              </button>
            </div>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-sand" aria-hidden>
              <div className="h-full bg-gold" style={{ width: `${Math.round(assetShare * 100)}%` }} />
              <div className="h-full bg-ink/15" style={{ width: `${Math.round((1 - assetShare) * 100)}%` }} />
            </div>
          </section>

          <div className="grid gap-2 sm:grid-cols-2">
            <AddRow label="Add assets" onClick={() => openScreen("add-asset")} />
            <AddRow label="Add liabilities" onClick={() => openScreen("add-liability")} />
          </div>

          <CategorySection
            title="Assets"
            buckets={assetBuckets}
            empty="No assets yet."
            onViewAll={() => openScreen("assets")}
            editingId={editingId}
            editValue={editValue}
            setEditingId={setEditingId}
            setEditValue={setEditValue}
            onSave={saveEdit}
            onRemove={removeAccount}
          />

          <CategorySection
            title="Liabilities"
            buckets={liabilityBuckets}
            empty="No liabilities yet."
            onViewAll={() => openScreen("liabilities")}
            editingId={editingId}
            editValue={editValue}
            setEditingId={setEditingId}
            setEditValue={setEditValue}
            onSave={saveEdit}
            onRemove={removeAccount}
          />
        </>
      ) : null}

      {screen === "assets" ? (
        <KindScreen
          kind="asset"
          buckets={assetBuckets}
          total={totals.assets}
          series={series}
          range={range}
          onRange={setRange}
          onBack={() => openScreen("overview")}
          onAdd={() => openScreen("add-asset")}
          editingId={editingId}
          editValue={editValue}
          setEditingId={setEditingId}
          setEditValue={setEditValue}
          onSave={saveEdit}
          onRemove={removeAccount}
        />
      ) : null}

      {screen === "liabilities" ? (
        <KindScreen
          kind="liability"
          buckets={liabilityBuckets}
          total={totals.liabilities}
          series={series}
          range={range}
          onRange={setRange}
          onBack={() => openScreen("overview")}
          onAdd={() => openScreen("add-liability")}
          editingId={editingId}
          editValue={editValue}
          setEditingId={setEditingId}
          setEditValue={setEditValue}
          onSave={saveEdit}
          onRemove={removeAccount}
        />
      ) : null}
    </div>
  );
}

function KindScreen({
  kind,
  buckets,
  total,
  series,
  range,
  onRange,
  onBack,
  onAdd,
  editingId,
  editValue,
  setEditingId,
  setEditValue,
  onSave,
  onRemove,
}: {
  kind: AccountKind;
  buckets: ReturnType<typeof groupByCategory>;
  total: number;
  series: NetWorthPoint[];
  range: ChartRange;
  onRange: (range: ChartRange) => void;
  onBack: () => void;
  onAdd: () => void;
  editingId: string | null;
  editValue: string;
  setEditingId: (id: string | null) => void;
  setEditValue: (value: string) => void;
  onSave: (account: FinanceAccount) => Promise<void>;
  onRemove: (account: FinanceAccount) => Promise<void>;
}) {
  const change = changeForRange(series, kind === "asset" ? "assets" : "liabilities");
  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={onBack} className="self-start text-sm text-ink/50">
        ← Net worth
      </button>
      <section className="flex flex-col items-center gap-1 text-center">
        <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">
          All {kind === "asset" ? "assets" : "liabilities"}
        </p>
        <p className="font-display text-4xl tracking-tight text-ink">{formatUsd(total)}</p>
        <p className={cn("text-sm", change.amount < 0 ? "text-alert" : "text-ink/55")}>
          {formatSignedUsd(change.amount)}
          {change.percent !== 0 ? ` (${change.percent > 0 ? "+" : ""}${change.percent}%)` : ""} · {rangeLabel(range)}
        </p>
      </section>
      <NetWorthChart
        series={series}
        range={range}
        onRange={onRange}
        valueKey={kind === "asset" ? "assets" : "liabilities"}
      />
      <AddRow label={`Add ${kind === "asset" ? "assets" : "liabilities"}`} onClick={onAdd} />
      {buckets.length === 0 ? (
        <p className="text-sm text-ink/50">Nothing here yet. Add a manual account to get started.</p>
      ) : (
        buckets.map((bucket) => (
          <article key={bucket.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">{bucket.label}</p>
                <p className="text-lg text-ink">{formatUsd(bucket.total)}</p>
              </div>
              <p className="text-xs text-ink/45">
                {bucket.count} {bucket.count === 1 ? "account" : "accounts"}
              </p>
            </header>
            <ul className="divide-y divide-line">
              {bucket.accounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  editing={editingId === account.id}
                  editValue={editValue}
                  onEdit={() => {
                    setEditingId(account.id);
                    setEditValue(String(account.currentValue));
                  }}
                  onCancel={() => setEditingId(null)}
                  onChangeValue={setEditValue}
                  onSave={() => void onSave(account)}
                  onRemove={() => void onRemove(account)}
                />
              ))}
            </ul>
          </article>
        ))
      )}
    </div>
  );
}

function CategorySection({
  title,
  buckets,
  empty,
  onViewAll,
  editingId,
  editValue,
  setEditingId,
  setEditValue,
  onSave,
  onRemove,
}: {
  title: string;
  buckets: ReturnType<typeof groupByCategory>;
  empty: string;
  onViewAll: () => void;
  editingId: string | null;
  editValue: string;
  setEditingId: (id: string | null) => void;
  setEditValue: (value: string) => void;
  onSave: (account: FinanceAccount) => Promise<void>;
  onRemove: (account: FinanceAccount) => Promise<void>;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl text-ink">{title}</h2>
        <button type="button" onClick={onViewAll} className="text-sm text-gold-ink">
          View all ›
        </button>
      </div>
      {buckets.length === 0 ? (
        <p className="text-sm text-ink/50">{empty}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {buckets.slice(0, 4).map((bucket) => (
            <button
              key={bucket.id}
              type="button"
              onClick={onViewAll}
              className="rounded-2xl border border-line bg-white p-4 text-left shadow-sm"
            >
              <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">{bucket.label}</p>
              <p className="mt-2 text-2xl text-ink">{formatUsd(bucket.total)}</p>
              <p className="mt-1 text-xs text-ink/45">
                {bucket.count} {bucket.count === 1 ? "account" : "accounts"}
              </p>
            </button>
          ))}
        </div>
      )}
      {buckets[0]?.accounts.slice(0, 3).map((account) => (
        <div key={account.id} className="rounded-2xl border border-line bg-white shadow-sm">
          <AccountRow
            account={account}
            editing={editingId === account.id}
            editValue={editValue}
            onEdit={() => {
              setEditingId(account.id);
              setEditValue(String(account.currentValue));
            }}
            onCancel={() => setEditingId(null)}
            onChangeValue={setEditValue}
            onSave={() => void onSave(account)}
            onRemove={() => void onRemove(account)}
          />
        </div>
      ))}
    </section>
  );
}

function AccountRow({
  account,
  editing,
  editValue,
  onEdit,
  onCancel,
  onChangeValue,
  onSave,
  onRemove,
}: {
  account: FinanceAccount;
  editing: boolean;
  editValue: string;
  onEdit: () => void;
  onCancel: () => void;
  onChangeValue: (value: string) => void;
  onSave: () => void;
  onRemove: () => void;
}) {
  const locked = isSyncedAccount(account);
  return (
    <li className="flex list-none flex-col gap-2 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{account.name}</p>
          {account.subtitle ? <p className="truncate text-xs text-ink/45">{account.subtitle}</p> : null}
        </div>
        {editing ? (
          <input
            value={editValue}
            onChange={(event) => onChangeValue(event.target.value)}
            inputMode="decimal"
            className="h-9 w-28 rounded-lg border border-line bg-sand px-2 text-right text-sm outline-none focus:border-gold"
            autoFocus
          />
        ) : (
          <p className="shrink-0 text-sm text-ink">{formatUsd(account.currentValue)}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        {editing ? (
          <>
            <button type="button" onClick={onSave} className="text-gold-ink">
              Save
            </button>
            <button type="button" onClick={onCancel} className="text-ink/45">
              Cancel
            </button>
          </>
        ) : (
          <>
            {!locked ? (
              <button type="button" onClick={onEdit} className="text-gold-ink">
                Update value
              </button>
            ) : (
              <span className="text-ink/40">{account.source === "closet" ? "Synced from Closet" : "Synced from Assets"}</span>
            )}
            {!locked ? (
              <button type="button" onClick={onRemove} className="text-ink/40">
                Archive
              </button>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}

function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-gold/50 bg-sand/50 text-sm text-gold-ink"
    >
      <span aria-hidden>+</span>
      {label}
    </button>
  );
}

function rangeLabel(range: ChartRange) {
  if (range === "1W") return "last week";
  if (range === "1M") return "last month";
  if (range === "3M") return "last 3 months";
  if (range === "YTD") return "year to date";
  if (range === "1Y") return "last year";
  return "all time";
}
