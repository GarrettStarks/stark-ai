import type { Metadata } from "next";
import { SignInScreen } from "@/components/auth/SignInScreen";
import { safeNext } from "@/lib/auth-path";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  confirm: "That link expired or was already used. Sign in, or request a new one.",
  config: "Sign-in is not configured yet.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const query = await searchParams;
  return <SignInScreen nextPath={safeNext(query.next)} notice={query.error ? NOTICES[query.error] : undefined} />;
}
