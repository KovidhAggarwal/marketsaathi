import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { SettingsForm } from "@/components/core/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">⚙️ Agent Settings</h1>
        <p className="mt-1 text-muted">Decide how much the agent does on its own, and how much it can spend.</p>
      </header>
      <SettingsForm settings={s.core.settings} />
    </div>
  );
}
