import { requireUser } from "@/lib/session";
import { getFeed } from "@/agent/runtime/feed";
import { LiveFeed } from "@/components/core/LiveFeed";
import { WatchmanPanel } from "@/components/core/WatchmanPanel";
import { watchStatus } from "@/agent/watch-status";
import { PageHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";

export default async function AutopilotPage() {
  const user = await requireUser();
  const [feed, watch] = await Promise.all([getFeed(user.id), watchStatus(user.id)]);
  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Autopilot"
        title="Live Feed"
        description={<>Your marketing agent works for {user.chosenName || user.onboarding.businessName} every day. Watch each step here.</>}
      />
      <WatchmanPanel initial={watch} />
      <LiveFeed initial={feed} />
    </div>
  );
}
