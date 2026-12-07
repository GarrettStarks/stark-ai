import type { Metadata } from "next";
import { WishlistDetail } from "@/components/closet/WishlistDetail";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Wishlist" };

export default async function WishlistItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <WishlistDetail id={id} />
    </AppShell>
  );
}
