"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthField, AuthShell, GoldButton } from "@/components/auth/AuthChrome";
import { authError, safeNext } from "@/lib/auth-path";
import { getSupabase } from "@/lib/supabase/browser";

export function SignInScreen({ nextPath, notice }: { nextPath?: string; notice?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(notice ?? null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet.");
      return;
    }
    setPending(true);
    setError(null);
    const { error: signError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signError) {
      setError(authError(signError.message));
      setPending(false);
      return;
    }
    router.push(safeNext(nextPath));
    router.refresh();
  }

  return (
    <AuthShell
      title="Sign in"
      footer={
        <p>
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-semibold text-gold-ink">
            Sign up
          </Link>
        </p>
      }
    >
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
        <AuthField
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {error ? (
          <p className="text-sm text-alert" role="alert">
            {error}
          </p>
        ) : null}
        <GoldButton type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </GoldButton>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link href="/forgot-password" className="text-ink/60">
          Forgot your password?
        </Link>
      </p>
    </AuthShell>
  );
}
