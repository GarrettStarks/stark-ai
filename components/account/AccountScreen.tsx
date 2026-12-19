"use client";

import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type Ref } from "react";
import { useRouter } from "next/navigation";
import { GoldButton } from "@/components/auth/AuthChrome";
import { useAuth } from "@/components/auth/AuthProvider";
import { authError } from "@/lib/auth-path";
import { personalLogsReady } from "@/lib/data";
import { HOME_THEMES, type HomeTheme } from "@/lib/homeTheme";
import { navLabel, toggleableModules, type ModuleCode } from "@/lib/modules";
import { cn } from "@/lib/cn";
import { getSupabase } from "@/lib/supabase/browser";

export function AccountScreen({ reset = false }: { reset?: boolean }) {
  const router = useRouter();
  const { profile, loading, enabledModules, homeTheme, setModuleEnabled, setHomeTheme, refresh } = useAuth();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [logsReady, setLogsReady] = useState<boolean | null>(null);
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [themeError, setThemeError] = useState<string | null>(null);

  useEffect(() => {
    setName(profile.displayName);
    setEmail(profile.email);
    setPhone(profile.phone);
  }, [profile.displayName, profile.email, profile.phone]);

  useEffect(() => {
    let cancel = false;
    personalLogsReady()
      .then((ready) => {
        if (!cancel) setLogsReady(ready);
      })
      .catch(() => {
        if (!cancel) setLogsReady(null);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const firstName = (name || profile.email).trim().split(/\s+/)[0] ?? "";
  const initials = (name || profile.email || "?").trim().slice(0, 1).toUpperCase();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password && password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (password && password.length < 6) {
      setError("Use at least 6 characters.");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      setError("Your account is not connected.");
      return;
    }
    setPending(true);
    setError(null);
    setSaved(null);
    const emailChanged = email.trim().toLowerCase() !== profile.email.toLowerCase();
    const { error: updateError } = await supabase.auth.updateUser({
      email: emailChanged ? email.trim() : undefined,
      password: password || undefined,
      data: { display_name: name.trim(), phone: phone.trim() },
    });
    if (updateError) {
      setError(authError(updateError.message));
      setPending(false);
      return;
    }
    await refresh();
    setPassword("");
    setConfirm("");
    setSaved(emailChanged ? "Saved. Confirm the new email from the link we sent." : "Saved.");
    setPending(false);
    router.refresh();
  }

  async function toggleModule(code: ModuleCode, enabled: boolean) {
    setModuleError(null);
    try {
      await setModuleEnabled(code, enabled);
      setModuleError(null);
    } catch (err) {
      setModuleError(err instanceof Error ? err.message : "Couldn't update modules.");
    }
  }

  async function chooseTheme(theme: HomeTheme) {
    setThemeError(null);
    try {
      await setHomeTheme(theme);
    } catch (err) {
      setThemeError(err instanceof Error ? err.message : "Couldn't update the home theme.");
    }
  }

  async function signOut() {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-6">
      <h1 className="font-display text-3xl text-ink">Profile</h1>
      <div className="mt-5 flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-gold bg-sand font-display text-xl text-ink">
          {initials}
        </div>
        <div>
          <button type="button" onClick={() => nameRef.current?.focus()} className="text-sm font-medium text-gold-ink">
            Edit profile
          </button>
          <p className="text-base text-ink">Hi there{firstName ? `, ${firstName}` : ""}!</p>
          <button type="button" onClick={() => void signOut()} className="text-sm text-ink/55">
            Sign out
          </button>
        </div>
      </div>

      <form onSubmit={(event) => void save(event)} className="mt-6 space-y-3">
        <Field label="Name" value={name} onChange={setName} autoComplete="name" inputRef={nameRef} />
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field label="Phone" type="tel" value={phone} onChange={setPhone} autoComplete="tel" />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder={reset ? "Choose a new password" : "Leave blank to keep"}
        />
        <Field
          label="Confirm password"
          type="password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          placeholder="Confirm password"
        />
        {reset ? <p className="text-sm text-ink/60">Choose a new password, then save.</p> : null}
        {error ? (
          <p className="text-sm text-alert" role="alert">
            {error}
          </p>
        ) : null}
        {saved ? <p className="text-sm text-gold-ink">{saved}</p> : null}
        {profile.id && logsReady === false ? (
          <p className="text-sm leading-relaxed text-ink/55">
            You are signed in. Workout and nutrition logs stay shared until the database update is applied.
          </p>
        ) : null}
        <GoldButton type="submit" disabled={pending || !profile.id}>
          {pending ? "Saving…" : "Save"}
        </GoldButton>
      </form>

      <section className="mt-10">
        <label className="block">
          <span className="mb-1.5 block text-xs text-ink/45">Background Theme</span>
          <select
            value={homeTheme}
            disabled={!profile.id}
            onChange={(event) => void chooseTheme(event.target.value as HomeTheme)}
            className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none focus:border-gold disabled:opacity-40"
          >
            {HOME_THEMES.map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.label}
              </option>
            ))}
          </select>
        </label>
        {themeError ? (
          <p className="mt-3 text-sm text-alert" role="alert">
            {themeError}
          </p>
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl text-ink">Modules</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink/55">
          Choose what shows in the menu. Home and Account stay on.
        </p>
        {loading ? <p className="mt-4 text-sm text-ink/55">Loading…</p> : null}
        <ul className={cn("mt-4 divide-y divide-line border-y border-line", loading && "hidden")}>
          {toggleableModules().map((mod) => {
            const on = enabledModules.includes(mod.code);
            const label = navLabel(mod.href);
            return (
              <li key={mod.code} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p id={`module-${mod.code}`} className="text-base text-ink">
                    {label}
                  </p>
                  <p className="text-sm text-ink/50">{mod.blurb}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-labelledby={`module-${mod.code}`}
                  disabled={!profile.id}
                  onClick={() => void toggleModule(mod.code, !on)}
                  className={cn(
                    "relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40",
                    on ? "bg-gold" : "bg-line",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                      on && "translate-x-5",
                    )}
                  />
                </button>
              </li>
            );
          })}
        </ul>
        {moduleError ? (
          <p className="mt-3 text-sm text-alert" role="alert">
            {moduleError}
          </p>
        ) : null}
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  inputRef,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-ink/45">{label}</span>
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full rounded-xl border border-transparent bg-sand px-4 text-base text-ink outline-none placeholder:text-ink/35 focus:border-gold"
        {...props}
      />
    </label>
  );
}
