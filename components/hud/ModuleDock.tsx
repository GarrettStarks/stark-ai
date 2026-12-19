"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { cn } from "@/lib/cn";
import { MODULES, navLabel, moduleIsCurrent } from "@/lib/modules";

export function ModuleDock() {
  const pathname = usePathname();
  const { loading, enabledModules } = useAuth();
  const currentRef = useRef<HTMLAnchorElement>(null);
  const enabled = new Set(enabledModules);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);
  const items = [
    ...MODULES.filter((mod) => mod.code === "CMD" || (!loading && enabled.has(mod.code))).map((mod) => ({
      href: mod.href,
      label: navLabel(mod.href),
      current: moduleIsCurrent(mod.href, pathname),
      icon: iconFor(mod.href),
    })),
    {
      href: "/account",
      label: navLabel("/account"),
      current: moduleIsCurrent("/account", pathname),
      icon: iconFor("/account"),
    },
  ];

  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur-md lg:static lg:border-r lg:border-t-0 lg:bg-white lg:backdrop-blur-none"
    >
      <ul className="dock-pane dock-list flex overflow-x-auto px-1 [scrollbar-width:none] lg:flex lg:flex-col lg:justify-start lg:gap-1 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        <li className="mb-4 hidden px-2 font-display text-xl tracking-[0.08em] text-ink lg:block">STARK</li>
        {items.map((item) => (
          <li key={item.href} className="min-w-0 flex-1 lg:w-full lg:flex-none">
            <Link
              href={item.href}
              ref={item.current ? currentRef : undefined}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "flex min-h-12 w-full min-w-[3.15rem] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[9px] leading-none tracking-tight lg:min-h-11 lg:min-w-0 lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:text-sm lg:leading-normal lg:tracking-normal",
                item.current ? "text-gold-ink" : "text-ink/45 hover:text-ink",
              )}
            >
              <span className="h-5 w-5" aria-hidden>
                {item.icon}
              </span>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function iconFor(href: string): ReactNode {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-5 w-5",
  };
  switch (href) {
    case "/":
      return (
        <svg {...props}>
          <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
        </svg>
      );
    case "/health":
      return (
        <svg {...props}>
          <path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z" />
        </svg>
      );
    case "/productivity":
      return (
        <svg {...props}>
          <path d="M8 4h11v16H8z" />
          <path d="M8 8H5m3 4H5m3 4H5" />
        </svg>
      );
    case "/finance":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M3 10h18" />
        </svg>
      );
    case "/assets":
      return (
        <svg {...props}>
          <rect x="4" y="8" width="16" height="11" rx="1.5" />
          <path d="M8 8V6.5A1.5 1.5 0 0 1 9.5 5h5A1.5 1.5 0 0 1 16 6.5V8" />
          <path d="M4 12h16" />
        </svg>
      );
    case "/closet":
      return (
        <svg {...props}>
          <circle cx="12" cy="5.5" r="1.6" />
          <path d="M12 7.1v1.6" />
          <path d="M12 8.7 5.5 14" />
          <path d="M12 8.7 18.5 14" />
          <path d="M5.5 14c1.8 2.1 3.9 3.2 6.5 3.2s4.7-1.1 6.5-3.2" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="3" />
          <path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" />
        </svg>
      );
  }
}
