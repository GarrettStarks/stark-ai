import { ArcReactor } from "@/components/hud/ArcReactor";
import { moduleByCode, type ModuleCode } from "@/lib/modules";

export function StandbyPlate({ code }: { code: ModuleCode }) {
  const mod = moduleByCode(code);
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <ArcReactor caption={false} />
      <h1 className="mt-4 font-display text-4xl text-ink">{mod.name}</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink/70">{mod.blurb}</p>
      <p className="mt-6 text-[11px] uppercase tracking-[0.28em] text-gold-ink">Coming soon</p>
    </div>
  );
}
