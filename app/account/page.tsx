import type { Metadata } from "next";
import { AccountScreen } from "@/components/account/AccountScreen";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Profile" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const query = await searchParams;
  return (
    <AppShell>
      <AccountScreen reset={query.reset === "1"} />
    </AppShell>
  );
}
