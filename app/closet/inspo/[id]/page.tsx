import type { Metadata } from "next";
import { InspoDetail } from "@/components/closet/InspoDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Inspo" };

export default async function InspoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <InspoDetail id={id} />
    </AppShell>
  );
}
