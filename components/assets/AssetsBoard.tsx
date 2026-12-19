"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AssetForm } from "@/components/assets/AssetForm";
import { PlanForm } from "@/components/assets/PlanForm";
import { Notice } from "@/components/hud/HudFrame";
import {
  ASSET_KINDS,
  kindForType,
  listAssets,
  listOpenTasks,
  mileageUnit,
  realizedDepreciation,
  type Asset,
  type AssetKind,
  type MaintenanceTask,
} from "@/lib/assets";
import { listPlans, type PlanSummary } from "@/lib/assetPlans";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { formatUsd } from "@/lib/finance";

type Screen = AssetKind | "plan" | "add" | "add-plan";

const TABS: { id: AssetKind | "plan"; label: string }[] = [...ASSET_KINDS, { id: "plan", label: "Plan" }];

export function AssetsBoard({ initialScreen = "vehicles" }: { initialScreen?: Screen }) {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [kind, setKind] = useState<AssetKind>(
    initialScreen === "add" || initialScreen === "plan" || initialScreen === "add-plan" ? "vehicles" : initialScreen,
  );
  const [assets, setAssets] = useState<Asset[]>([]);
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectedTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedTabRef.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [screen, kind, loading]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextAssets, nextTasks, nextPlans] = await Promise.all([listAssets(), listOpenTasks(), listPlans()]);
      setAssets(nextAssets);
      setTasks(nextTasks);
      setPlans(nextPlans);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load assets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openScreen(next: Screen) {
    setScreen(next);
    if (next !== "add" && next !== "add-plan" && next !== "plan") setKind(next);
    const path =
      next === "vehicles" ? "/assets" : next === "add" ? `/assets?screen=add` : `/assets?screen=${next}`;
    if (`${window.location.pathname}${window.location.search}` !== path) {
      window.history.replaceState(window.history.state, "", path);
    }
  }

  const grouped = useMemo(() => {
    const map: Record<AssetKind, Asset[]> = { vehicles: [], property: [], personal: [] };
    for (const asset of assets) map[kindForType(asset.assetType)].push(asset);
    return map;
  }, [assets]);

  const visible = grouped[kind];
  const due = tasks.filter((task) => visible.some((asset) => asset.id === task.assetId));
  const totalValue = visible.reduce((sum, asset) => sum + (asset.estimatedMarketValue ?? 0), 0);
  const onPlan = screen === "plan" || screen === "add-plan";
  const addLabel = onPlan
    ? "plan"
    : kind === "vehicles"
      ? "vehicle"
      : kind === "property"
        ? "property"
        : "personal item";
  const heading =
    screen === "add-plan"
      ? "Add plan"
      : screen === "add"
        ? "Add item"
      : screen === "plan"
        ? "Plan"
        : ASSET_KINDS.find((item) => item.id === kind)?.label;

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        <p className="text-sm text-ink/50">Loading assets…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <header>
        <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">Assets</p>
        <h1 className="font-display text-3xl text-ink">{heading}</h1>
      </header>

      {error ? <Notice>{error}</Notice> : null}

      {screen !== "add" && screen !== "add-plan" ? (
        <div className="flex items-center gap-3">
          <div
            className="flex min-w-0 flex-1 gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
          >
            {TABS.map((item) => {
              const selected = item.id === "plan" ? screen === "plan" : screen !== "plan" && kind === item.id;
              return (
                <button
                  key={item.id}
                  ref={selected ? selectedTabRef : undefined}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => openScreen(item.id)}
                  className={cn(
                    "h-10 shrink-0 border-b-2 text-sm",
                    selected ? "border-gold text-ink" : "border-transparent text-ink/45",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label={`Add ${addLabel}`}
            onClick={() => openScreen(onPlan ? "add-plan" : "add")}
            className="flex h-10 w-10 shrink-0 items-center justify-center text-ink"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}

      {screen === "add" ? (
        <AssetForm
          kind={kind}
          onCancel={() => openScreen(kind)}
          onSaved={(asset) => {
            window.location.href = `/assets/${asset.id}`;
          }}
        />
      ) : screen === "add-plan" ? (
        <PlanForm
          onCancel={() => openScreen("plan")}
          onSaved={(plan) => {
            window.location.href = `/assets/plan/${plan.id}`;
          }}
        />
      ) : screen === "plan" ? (
        <PlanList plans={plans} />
      ) : (
        <>
          <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Estimated value</p>
            <p className="mt-1 font-display text-3xl text-ink">{formatUsd(totalValue)}</p>
            <p className="mt-1 text-xs text-ink/45">
              {visible.length} {visible.length === 1 ? "item" : "items"}
              {due.length ? ` · ${due.length} open ${due.length === 1 ? "task" : "tasks"}` : ""}
            </p>
          </section>

          {visible.length === 0 ? (
            <p className="text-sm text-ink/50">Nothing in this group yet.</p>
          ) : (
            <ul className="grid gap-3">
              {visible.map((asset) => {
                const depreciation = realizedDepreciation(asset);
                const openCount = tasks.filter((task) => task.assetId === asset.id).length;
                return (
                  <li key={asset.id}>
                    <Link
                      href={`/assets/${asset.id}`}
                      className="block rounded-2xl border border-line bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{asset.name}</p>
                          <p className="truncate text-xs text-ink/45">
                            {[asset.year, asset.make, asset.model, asset.owner, asset.address].filter(Boolean).join(" · ") ||
                              "No details yet"}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm text-ink">
                          {asset.estimatedMarketValue != null ? formatUsd(asset.estimatedMarketValue) : "No value"}
                        </p>
                      </div>
                      <p className="mt-2 text-xs text-ink/45">
                        {asset.assetType === "vehicle" && asset.currentMileageOrHours != null
                          ? `${asset.currentMileageOrHours.toLocaleString()} ${mileageUnit(asset)}`
                          : null}
                        {asset.assetType === "vehicle" && asset.currentMileageOrHours != null && openCount ? " · " : null}
                        {openCount ? `${openCount} open ${openCount === 1 ? "task" : "tasks"}` : null}
                        {depreciation
                          ? `${openCount || asset.currentMileageOrHours != null ? " · " : ""}${
                              depreciation.amount >= 0 ? "Depreciated" : "Appreciated"
                            } ${formatUsd(Math.abs(depreciation.amount))}`
                          : null}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {due.length ? (
            <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
              <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Open maintenance</p>
              <ul className="mt-1 divide-y divide-line">
                {due.slice(0, 6).map((task) => {
                  const asset = assets.find((item) => item.id === task.assetId);
                  return (
                    <li key={task.id}>
                      <Link href={`/assets/${task.assetId}`} className="flex min-h-12 flex-col justify-center py-2">
                        <p className="text-sm text-ink">{task.title}</p>
                        <p className="text-xs text-ink/45">
                          {asset?.name}
                          {task.dueMileageOrHours != null ? ` · due at ${task.dueMileageOrHours.toLocaleString()}` : ""}
                          {task.dueDate ? ` · ${formatDay(task.dueDate)}` : ""}
                          {task.priority === "high" ? " · high" : ""}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {due.length > 6 ? (
                <p className="mt-2 text-xs text-ink/45">{due.length - 6} more open {due.length - 6 === 1 ? "task" : "tasks"}</p>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function PlanList({ plans }: { plans: PlanSummary[] }) {
  if (plans.length === 0) {
    return <p className="text-sm text-ink/50">No planned purchases yet.</p>;
  }
  return (
    <ul className="grid gap-3">
      {plans.map((plan) => (
        <li key={plan.id}>
          <Link href={`/assets/plan/${plan.id}`} className="block overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
            <PlanCover plan={plan} />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{plan.name}</p>
                  <p className="truncate text-xs text-ink/45">
                    {[plan.make, plan.model].filter(Boolean).join(" · ") || "Acquisition plan"}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-ink">
                  {plan.targetPrice != null ? formatUsd(plan.targetPrice) : "No target"}
                </p>
              </div>
              <p className="mt-2 text-xs text-ink/45">
                {plan.targetDate ? `Target ${formatDay(plan.targetDate)}` : "No target date"}
                {plan.milestoneCount
                  ? ` · ${plan.milestoneCount} ${plan.milestoneCount === 1 ? "milestone" : "milestones"}`
                  : ""}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PlanCover({ plan }: { plan: PlanSummary }) {
  const cover = plan.cover;
  if (cover?.kind === "html") {
    return (
      <div className="flex aspect-[16/9] items-center justify-center bg-[#dbe6e9] text-sm tracking-[0.18em] text-[#10232d]">
        INTERACTIVE TOUR
      </div>
    );
  }
  if (cover?.kind === "video" && cover.url) {
    return <video src={cover.url} className="aspect-[16/9] w-full object-cover" muted />;
  }
  if (cover?.url) {
    return <img src={cover.url} alt="" className="aspect-[16/9] w-full object-cover" />;
  }
  return <div className="aspect-[16/9] bg-sand" />;
}
