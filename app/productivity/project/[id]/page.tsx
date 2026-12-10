import type { Metadata } from "next";
import { ProjectNotebook } from "@/components/productivity/ProjectNotebook";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <ProjectNotebook id={id} />
    </AppShell>
  );
}
