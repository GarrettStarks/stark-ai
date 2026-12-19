"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StarkViewer } from "@/components/assets/StarkViewer";
import { loadPlanDetail } from "@/lib/assetPlans";

export function PlanTour({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [name, setName] = useState("Tour");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    void loadPlanDetail(id)
      .then((detail) => {
        const html = detail?.media.find((item) => item.kind === "html" && item.url);
        if (!detail || !html?.url) {
          setMissing(true);
          return;
        }
        setName(detail.plan.name);
        setSrc(html.url);
      })
      .catch(() => setMissing(true));
  }, [id]);

  if (missing) {
    return (
      <div className="flex min-h-dvh flex-col gap-4 px-4 py-6">
        <Link href={`/assets/plan/${id}`} className="inline-flex min-h-11 items-center text-sm text-ink/50">
          ← Plan
        </Link>
        <p className="text-sm text-ink/50">No interactive tour is attached to this plan.</p>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-[#dbe6e9]">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4">
        <Link href={`/assets/plan/${id}`} className="inline-flex min-h-11 items-center text-sm text-ink/50">
          ← {name}
        </Link>
        <p className="text-[10px] uppercase tracking-[0.16em] text-gold-ink">Tour</p>
      </div>
      <div className="min-h-0 flex-1">
        {src ? <StarkViewer src={src} height="100%" /> : <p className="px-4 py-6 text-sm text-ink/50">Loading tour…</p>}
      </div>
    </div>
  );
}
