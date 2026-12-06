import { requireUser } from "@/lib/session";
import { getFeed } from "@/agent/runtime/feed";
import { LiveFeed } from "@/components/core/LiveFeed";
import { WatchmanPanel } from "@/components/core/WatchmanPanel";
import { watchStatus } from "@/agent/watch-status";

export const dynamic = "force-dynamic";

export default async function AutopilotPage() {
  const user = await requireUser();
  const [feed, watch] = await Promise.all([getFeed(user.id), watchStatus(user.id)]);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">🟢 Live Feed</h1>
        <p className="mt-1 text-muted">
          Your marketing agent works for {user.chosenName || user.onboarding.businessName} every day. Watch each step here.
        </p>
      </header>
      <WatchmanPanel initial={watch} />
      <LiveFeed initial={feed} />
    </div>
  );
}
