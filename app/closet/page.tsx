import type { Metadata } from "next";
import { ClosetBoard } from "@/components/closet/ClosetBoard";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Closet" };

export default function ClosetPage() {
  return (
    <AppShell>
      <ClosetBoard />
    </AppShell>
  );
}
