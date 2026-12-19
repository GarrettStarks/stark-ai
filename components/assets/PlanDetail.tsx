"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PlanForm } from "@/components/assets/PlanForm";
import { StarkViewer } from "@/components/assets/StarkViewer";
import { GoldButton } from "@/components/auth/AuthChrome";
import { Notice } from "@/components/hud/HudFrame";
import {
  addMilestone,
  addPlanMedia,
  loadPlanDetail,
  milestoneProgress,
  planCover,
  removeMilestone,
  removePlanMedia,
  setPlanMediaCover,
  updateMilestone,
  updatePlan,
  type MilestoneKind,
  type PlanDetail as PlanDetailData,
  type PlanMedia,
  type PlanMilestone,
} from "@/lib/assetPlans";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { formatUsd, listAccounts, totalsFromAccounts } from "@/lib/finance";

const FIELD =
  "h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold";

export function PlanDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<PlanDetailData | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [netWorth, setNetWorth] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [next, accounts] = await Promise.all([loadPlanDetail(id), listAccounts().catch(() => [])]);
      if (!next) {
        setMissing(true);
        setDetail(null);
        return;
      }
      setMissing(false);
      setDetail(next);
      setActiveId((current) => current ?? planCover(next.media)?.id ?? null);
      if (accounts.length) setNetWorth(totalsFromAccounts(accounts).netWorth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this plan.");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (missing) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        <Link href="/assets?screen=plan" className="inline-flex min-h-11 items-center text-sm text-ink/50">
          ← Plan
        </Link>
        <p className="text-sm text-ink/50">That plan is not in Assets.</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
        {error ? <Notice>{error}</Notice> : <p className="text-sm text-ink/50">Loading plan…</p>}
      </div>
    );
  }

  const { plan, media, milestones } = detail;
  const active = media.find((item) => item.id === activeId) ?? planCover(media);

  async function upload(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        const saved = await addPlanMedia(plan.id, file);
        setActiveId(saved.id);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add media.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <Link href="/assets?screen=plan" className="inline-flex min-h-11 items-center text-sm text-ink/50">
        ← Plan
      </Link>

      {error ? <Notice>{error}</Notice> : null}

      {editing ? (
        <PlanForm
          plan={plan}
          onCancel={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await load();
          }}
        />
      ) : (
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gold-ink">Plan</p>
            <h1 className="font-display text-3xl break-words text-ink">{plan.name}</h1>
            <p className="mt-1 text-sm text-ink/50">
              {[plan.make, plan.model].filter(Boolean).join(" · ") || "Acquisition plan"}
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

      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        {active?.kind === "html" ? (
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
            <p className="text-xs text-ink/50">Interactive tour</p>
            <Link
              href={`/assets/plan/${plan.id}/tour`}
              className="inline-flex min-h-11 shrink-0 items-center text-sm text-gold-ink"
            >
              Open tour
            </Link>
          </div>
        ) : null}
        <MediaStage media={active} />
        <div className="flex items-center gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {media.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveId(item.id)}
              className={cn(
                "relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-sand",
                active?.id === item.id ? "border-gold" : "border-line",
              )}
              aria-label={item.fileName ?? item.kind}
            >
              <Thumb media={item} />
              {item.isCover ? (
                <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-0.5 text-center text-[9px] uppercase tracking-[0.12em] text-white">
                  Cover
                </span>
              ) : null}
            </button>
          ))}
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-gold/50 bg-sand/50 text-lg text-gold-ink disabled:opacity-50"
            aria-label="Add photo or video"
          >
            {uploading ? "…" : "+"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/mp4,video/quicktime,video/webm"
            multiple
            className="sr-only"
            onChange={(event) => {
              const chosen = [...(event.target.files ?? [])];
              event.target.value = "";
              void upload(chosen);
            }}
          />
        </div>
        {active ? (
          <div className="flex items-center justify-between gap-3 px-3 pb-3">
            {active.isCover ? (
              <p className="inline-flex min-h-11 items-center text-sm text-ink/40">Cover</p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void setPlanMediaCover(active)
                    .then(() => load())
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not set the cover."));
                }}
                className="inline-flex min-h-11 items-center text-sm text-gold-ink"
              >
                Make cover
              </button>
            )}
            {active.kind !== "html" ? (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("Remove this media?")) return;
                  void removePlanMedia(active)
                    .then(() => {
                      setActiveId(null);
                      return load();
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not remove media."));
                }}
                className="inline-flex min-h-11 items-center text-sm text-ink/40"
              >
                Remove
              </button>
            ) : (
              <span />
            )}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Target</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-ink/45">Price</p>
            <p className="mt-1 text-sm text-ink">{plan.targetPrice != null ? formatUsd(plan.targetPrice) : "—"}</p>
          </div>
          <div>
            <p className="text-xs text-ink/45">Date</p>
            <p className="mt-1 text-sm text-ink">{plan.targetDate ? formatDay(plan.targetDate) : "—"}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">How to get there</p>
        <p className="mt-2 text-sm leading-relaxed text-ink/70">
          {plan.acquisitionPlan || "Add the path to purchase: income, savings, timing, and anything else that has to happen."}
        </p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Milestones</p>
        {netWorth != null ? (
          <p className="mt-1 text-xs text-ink/45">Current net worth {formatUsd(netWorth)}</p>
        ) : null}
        {milestones.length === 0 ? (
          <p className="mt-3 text-sm text-ink/50">No income or net worth milestones yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {milestones.map((milestone) => (
              <MilestoneRow
                key={milestone.id}
                milestone={milestone}
                netWorth={netWorth}
                onChange={load}
                onError={setError}
              />
            ))}
          </ul>
        )}
        <MilestoneForm
          onSave={async (input) => {
            await addMilestone({ planId: plan.id, ...input });
            await load();
          }}
        />
      </section>

      {plan.notes ? (
        <section className="rounded-2xl border border-line bg-white p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Notes</p>
          <p className="mt-2 text-sm leading-relaxed text-ink/70">{plan.notes}</p>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => {
          if (!window.confirm(`Mark ${plan.name} as acquired?`)) return;
          void updatePlan(plan.id, { status: "acquired" })
            .then(() => {
              window.location.href = "/assets?screen=plan";
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not update plan."));
        }}
        className="inline-flex min-h-11 items-center self-start text-sm text-ink/40"
      >
        Mark acquired
      </button>
    </div>
  );
}

function MediaStage({ media }: { media: PlanMedia | null }) {
  if (!media) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center bg-sand text-sm text-ink/45">
        Add photos, video, or keep the tour as the focus.
      </div>
    );
  }
  if (media.kind === "html" && media.url) {
    return (
      <div className="relative bg-[#dbe6e9]">
        <div className="h-[min(52dvh,28rem)] w-full lg:h-[min(70dvh,36rem)]">
          <StarkViewer src={media.url} height="100%" />
        </div>
      </div>
    );
  }
  if (media.kind === "video" && media.url) {
    return (
      <video src={media.url} controls playsInline className="aspect-[4/3] w-full bg-ink object-contain" />
    );
  }
  if (media.url) {
    return <img src={media.url} alt={media.fileName ?? "Plan media"} className="aspect-[4/3] w-full object-cover" />;
  }
  return (
    <div className="flex aspect-[4/3] items-center justify-center bg-sand text-sm text-ink/45">Media unavailable.</div>
  );
}

function Thumb({ media }: { media: PlanMedia }) {
  if (media.kind === "html") {
    return <span className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.12em] text-gold-ink">3D</span>;
  }
  if (media.kind === "video" && media.url) {
    return <video src={media.url} className="h-full w-full object-cover" muted />;
  }
  if (media.url) {
    return <img src={media.url} alt="" className="h-full w-full object-cover" />;
  }
  return null;
}

function MilestoneRow({
  milestone,
  netWorth,
  onChange,
  onError,
}: {
  milestone: PlanMilestone;
  netWorth: number | null;
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const progress = milestoneProgress(milestone, netWorth);
  const [income, setIncome] = useState(milestone.currentAmount != null ? String(milestone.currentAmount) : "");
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink">
            {milestone.label || (milestone.kind === "income" ? "Income" : "Net worth")}
          </p>
          <p className="text-xs text-ink/45">
            {milestone.kind === "income" ? "Income" : "Net worth"} · {formatUsd(milestone.targetAmount)}
            {milestone.targetDate ? ` · ${formatDay(milestone.targetDate)}` : ""}
            {progress.current != null ? ` · now ${formatUsd(progress.current)}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void updateMilestone(milestone.id, { reached: !progress.reached })
              .then(onChange)
              .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not update milestone."));
          }}
          className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm text-gold-ink"
        >
          {progress.reached ? "Reached" : "Mark reached"}
        </button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand">
        <div className="h-full bg-gold" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
      </div>
      {milestone.kind === "income" ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const amount = income.trim() ? Number(income.replace(/[$,\s]/g, "")) : null;
            if (income.trim() && (!Number.isFinite(amount) || (amount ?? 0) < 0)) {
              onError("Enter a valid income amount.");
              return;
            }
            void updateMilestone(milestone.id, { currentAmount: amount })
              .then(onChange)
              .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not update income."));
          }}
        >
          <input
            value={income}
            onChange={(event) => setIncome(event.target.value)}
            inputMode="decimal"
            placeholder="Current income"
            className={FIELD}
          />
          <button type="submit" className="inline-flex min-h-12 shrink-0 items-center px-2 text-sm text-gold-ink">
            Save
          </button>
        </form>
      ) : null}
      <button
        type="button"
        onClick={() => {
          void removeMilestone(milestone.id)
            .then(onChange)
            .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not remove milestone."));
        }}
        className="mt-1 inline-flex min-h-11 items-center text-xs text-ink/40"
      >
        Remove
      </button>
    </li>
  );
}

function MilestoneForm({
  onSave,
}: {
  onSave: (input: {
    kind: MilestoneKind;
    label: string | null;
    targetAmount: number;
    currentAmount: number | null;
    targetDate: string | null;
  }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<MilestoneKind>("net_worth");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [current, setCurrent] = useState("");
  const [day, setDay] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const targetAmount = Number(amount.replace(/[$,\s]/g, ""));
      const currentAmount = current.trim() ? Number(current.replace(/[$,\s]/g, "")) : null;
      if (!Number.isFinite(targetAmount) || targetAmount < 0) throw new Error("Enter a valid milestone amount.");
      if (current.trim() && (!Number.isFinite(currentAmount) || (currentAmount ?? 0) < 0)) {
        throw new Error("Enter a valid current income.");
      }
      await onSave({
        kind,
        label: label || null,
        targetAmount,
        currentAmount,
        targetDate: day || null,
      });
      setLabel("");
      setAmount("");
      setCurrent("");
      setDay("");
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add milestone.");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex h-11 w-full items-center justify-center rounded-xl border border-dashed border-gold/50 bg-sand/40 text-sm text-gold-ink"
      >
        Add milestone
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-2">
      <div className="flex gap-2">
        {(["net_worth", "income"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setKind(item)}
            className={cn(
              "h-10 rounded-full border px-3 text-sm",
              kind === item ? "border-gold bg-sand text-gold-ink" : "border-line text-ink/55",
            )}
          >
            {item === "income" ? "Income" : "Net worth"}
          </button>
        ))}
      </div>
      <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Label (optional)" className={FIELD} />
      <input
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        inputMode="decimal"
        required
        placeholder="Target amount"
        className={FIELD}
      />
      {kind === "income" ? (
        <input
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          inputMode="decimal"
          placeholder="Current income (optional)"
          className={FIELD}
        />
      ) : null}
      <input type="date" value={day} onChange={(event) => setDay(event.target.value)} className={FIELD} />
      {error ? <Notice>{error}</Notice> : null}
      <GoldButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add milestone"}
      </GoldButton>
      <button type="button" onClick={() => setOpen(false)} className="flex h-11 items-center justify-center text-sm text-ink/50">
        Cancel
      </button>
    </form>
  );
}
