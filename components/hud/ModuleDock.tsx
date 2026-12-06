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
      <ul className="flex gap-1 overflow-x-auto px-2 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-start lg:gap-1 lg:overflow-visible lg:px-3 lg:py-6">
        <li className="mb-4 hidden px-2 font-display text-xl tracking-[0.08em] text-ink lg:block">STARK</li>
        {items.map((item) => (
          <li key={item.href} className="shrink-0 lg:shrink">
            <Link
              href={item.href}
              ref={item.current ? currentRef : undefined}
              aria-current={item.current ? "page" : undefined}
              className={cn(
                "flex min-h-12 min-w-[4.4rem] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[10px] lg:min-h-11 lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:text-sm",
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
    case "/vitals":
      return (
        <svg {...props}>
          <path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z" />
        </svg>
      );
    case "/fuel":
      return (
        <svg {...props}>
          <path d="M12 3c2 3 5 5.2 5 9a5 5 0 0 1-10 0c0-3.8 3-6 5-9z" />
        </svg>
      );
    case "/performance":
      return (
        <svg {...props}>
          <path d="M4 14h3l2-5 3 9 2-4h6" />
        </svg>
      );
    case "/operations":
      return (
        <svg {...props}>
          <path d="M8 4h11v16H8z" />
          <path d="M8 8H5m3 4H5m3 4H5" />
        </svg>
      );
    case "/assets":
      return (
        <svg {...props}>
          <path d="M4 8h16v11H4z" />
          <path d="M8 8V6h8v2" />
        </svg>
      );
    case "/treasury":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M3 10h18" />
        </svg>
      );
    case "/protocols":
      return (
        <svg {...props}>
          <path d="M7 7h10v10H7z" />
          <path d="M9 3h6M9 21h6" />
        </svg>
      );
    case "/intel":
      return (
        <svg {...props}>
          <path d="M6 4h9l3 3v13H6z" />
          <path d="M15 4v3h3M9 12h6M9 16h4" />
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
