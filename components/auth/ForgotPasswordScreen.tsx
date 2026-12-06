"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthField, AuthShell, GoldButton } from "@/components/auth/AuthChrome";
import { authError } from "@/lib/auth-path";
import { getSupabase } from "@/lib/supabase/browser";

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) {
      setError("Password reset is not configured yet.");
      return;
    }
    setPending(true);
    setError(null);
    const origin = window.location.origin;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/account?reset=1")}`,
    });
    if (resetError) {
      setError(authError(resetError.message));
      setPending(false);
      return;
    }
    setSent(true);
    setPending(false);
  }

  return (
    <AuthShell
      title="Reset password"
      footer={
        <Link href="/login" className="font-semibold text-gold-ink">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p className="text-center text-sm leading-relaxed text-ink/75">
          If {email.trim()} has an account, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-3">
          <AuthField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="Email ID"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          {error ? (
            <p className="text-sm text-alert" role="alert">
              {error}
            </p>
          ) : null}
          <GoldButton type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send link"}
          </GoldButton>
        </form>
      )}
    </AuthShell>
  );
}
