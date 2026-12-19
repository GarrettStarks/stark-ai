import type { Metadata } from "next";
import { AssetDetail } from "@/components/assets/AssetDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <AssetDetail id={id} />
    </AppShell>
  );
}
