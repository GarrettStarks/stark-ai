import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function GoldButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "h-12 w-full rounded-full bg-gold text-sm font-semibold tracking-[0.16em] text-white uppercase disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function AuthField({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-ink/50">{label}</span>
      <input
        className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        {...props}
      />
    </label>
  );
}

export function AuthShell({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="app-screen mx-auto flex w-full max-w-sm flex-col justify-center px-6 py-12">
      <Mark />
      <h1 className="mt-8 text-center font-display text-4xl text-ink">{title}</h1>
      <div className="mt-6">{children}</div>
      <div className="mt-6 text-center text-sm text-ink/70">{footer}</div>
    </main>
  );
}

export function Mark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col items-center text-center">
      <svg viewBox="0 0 64 64" className={compact ? "h-10 w-10" : "h-16 w-16"} aria-hidden>
        <path d="M32 4 L56 32 L32 60 L8 32 Z" fill="none" stroke="#c6a046" strokeWidth="2.4" />
        <path d="M32 16 L46 32 L32 48 L18 32 Z" fill="none" stroke="#c6a046" strokeWidth="1.6" />
      </svg>
      {compact ? null : (
        <>
          <p className="mt-3 font-display text-2xl tracking-[0.08em] text-ink">STARK</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.32em] text-ink/45">Personal</p>
        </>
      )}
    </div>
  );
}
