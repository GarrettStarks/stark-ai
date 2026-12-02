import { ArcReactor } from "@/components/hud/ArcReactor";
import { moduleByCode, type ModuleCode } from "@/lib/modules";

export function StandbyPlate({ code }: { code: ModuleCode }) {
  const mod = moduleByCode(code);
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <ArcReactor caption={false} className="w-40 opacity-90" />
      <p className="mt-6 font-display text-[11px] tracking-[0.42em] text-cyan">{mod.code}</p>
      <h1 className="mt-2 font-display text-3xl tracking-[0.14em] text-white">{mod.name}</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-silver/80">{mod.blurb}</p>
      <p className="mt-6 text-[11px] tracking-[0.32em] text-amber">STANDBY</p>
    </div>
  );
}
