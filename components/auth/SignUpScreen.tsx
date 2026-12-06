"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthField, AuthShell, GoldButton } from "@/components/auth/AuthChrome";
import { authError } from "@/lib/auth-path";
import { getSupabase } from "@/lib/supabase/browser";

export function SignUpScreen() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (password.length < 6) {
      setError("Use at least 6 characters.");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      setError("Sign-up is not configured yet.");
      return;
    }
    setPending(true);
    setError(null);
    const origin = window.location.origin;
    const { data, error: signError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
        data: { display_name: name.trim() },
      },
    });
    if (signError) {
      setError(authError(signError.message));
      setPending(false);
      return;
    }
    if (data.session) {
      window.location.assign("/");
      return;
    }
    setSent(true);
    setPending(false);
  }

  return (
    <AuthShell
      title="Sign up"
      footer={
        <p>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-gold-ink">
            Sign in
          </Link>
        </p>
      }
    >
      {sent ? (
        <p className="text-center text-sm leading-relaxed text-ink/75">
          Check {email.trim()} for a confirmation link. The first confirmed account keeps the logs already saved in Stark.
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-3">
          <AuthField
            label="Name"
            autoComplete="name"
            placeholder="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <AuthField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="Email ID"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <AuthField
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <AuthField
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Confirm password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            required
          />
          {error ? (
            <p className="text-sm text-alert" role="alert">
              {error}
            </p>
          ) : null}
          <GoldButton type="submit" disabled={pending}>
            {pending ? "Creating…" : "Sign up"}
          </GoldButton>
          <p className="text-center text-xs leading-relaxed text-ink/50">
            The first person to confirm an email keeps the logs already saved in Stark.
          </p>
        </form>
      )}
    </AuthShell>
  );
}
