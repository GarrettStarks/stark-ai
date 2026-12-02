"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { MODULES, moduleIsCurrent } from "@/lib/modules";

export function ModuleDock() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Systems"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-cyan/25 bg-[#05070d]/92 backdrop-blur-md lg:static lg:border-r lg:border-t-0 lg:bg-transparent lg:backdrop-blur-none"
    >
      <ul className="flex gap-1 overflow-x-auto px-2 py-2 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-center lg:gap-1 lg:overflow-visible lg:px-2">
        {MODULES.map((mod) => {
          const current = moduleIsCurrent(mod.href, pathname);
          return (
            <li key={mod.code} className="shrink-0 lg:shrink">
              <Link
                href={mod.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-12 min-w-[4.5rem] flex-col items-start justify-center border px-2 py-1.5 lg:min-w-0",
                  current
                    ? "border-cyan/70 bg-cyan/10 text-cyan shadow-[inset_0_0_18px_rgba(62,198,255,0.12)]"
                    : "border-transparent text-silver/70 hover:border-cyan/30 hover:text-silver",
                )}
              >
                <span className="font-display text-[11px] tracking-[0.22em]">{mod.code}</span>
                <span className="text-[10px] uppercase tracking-[0.08em]">{mod.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
