import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { SettingsForm } from "@/components/core/SettingsForm";
import { PageHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Autopilot"
        title="Agent Settings"
        description="Decide how much the agent does on its own, and how much it can spend."
      />
      <SettingsForm settings={s.core.settings} />
    </div>
  );
}
