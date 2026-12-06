import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { targetFestival } from "@/lib/intel/profile";
import { ActionButton } from "@/components/ActionButton";
import { FestivalRadar } from "@/components/intel/FestivalRadar";
import { InsightCard } from "@/components/intel/InsightCard";
import { CampaignHistory } from "@/components/intel/CampaignHistory";
import { scanNow } from "./actions";
import { PageHeader, SectionHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";

const RANK = { high: 0, medium: 1, low: 2 } as const;

export default async function InsightsPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const now = agentNow(state);
  const nowMs = now.getTime();

  const insights = state.intel.insights
    .filter((i) => !i.expiresAt || new Date(i.expiresAt).getTime() >= nowMs)
    .sort((a, b) => RANK[a.relevance] - RANK[b.relevance] || b.at.localeCompare(a.at));
  const anySimulated = insights.some((i) => i.simulated);
  const ideaTasks = state.core.tasks.filter((t) => t.type === "choose_campaign");
  const lastScan = insights.reduce<string | undefined>((m, i) => (!m || i.at > m ? i.at : m), undefined);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Autopilot"
        title="Trends & Ideas"
        description={
          <>
            Festivals, trends and competitor moves your agent is watching for {user.chosenName || user.onboarding.businessName}.
            {lastScan && (
              <span className="mt-1 block text-xs text-subtle">
                Last checked {new Date(lastScan).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </span>
            )}
          </>
        }
        actions={
          <ActionButton action={scanNow} pendingText="Looking…" variant="ghost">
            <Icon name="search" size={15} /> Look for ideas now
          </ActionButton>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section>
            <SectionHeader title="What the agent found" className="mb-0" />
            {anySimulated && (
              <p className="mt-2 rounded-xl border border-dashed border-line-strong bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
                Festival dates are real. Cards marked <b>Example data</b> are sample trend and competitor signals until live search
                and competitor tracking are connected: don&apos;t quote them as facts.
              </p>
            )}
            {insights.length === 0 ? (
              <EmptyState icon="search" title="Nothing yet" className="mt-3">
                Tap &ldquo;Look for ideas now&rdquo; or wait for the agent&apos;s daily check.
              </EmptyState>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {insights.map((i) => (
                  <InsightCard key={i.id} insight={i} />
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <CampaignHistory campaigns={state.core.campaigns} ideaTasks={ideaTasks} />
          <FestivalRadar now={now} focus={targetFestival(now)?.name} />
        </div>
      </div>
    </div>
  );
}
