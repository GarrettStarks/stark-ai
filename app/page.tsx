import { AppShell } from "@/components/shell/AppShell";
import { CommandScreen } from "@/components/command/CommandScreen";

export default function HomePage() {
  return (
    <AppShell>
      <CommandScreen />
    </AppShell>
  );
}
