import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import type { Post } from "@/lib/types/core";
import { TOOL } from "@/agent/contract";
import { ActionButton } from "@/components/ActionButton";
import { Badge, BudgetBar, PostCard, Stat } from "@/components/publishing/bits";
import { formatIst, istDayKey, istMonthKey } from "@/connectors/ist";
import { spentInMonthInr, spentOnDayInr } from "@/agent/tools/ads";
import { runStep, scheduleAnyway } from "./actions";
import { retryChannelAction } from "./compose/actions";
import { ChannelStatuses, hasPendingChannels } from "@/components/publishing/ChannelStatuses";
import { AutoRefresh } from "@/components/publishing/compose/AutoRefresh";
import { ButtonLink, EmptyState, Icon, PageHeader, SectionHeader, type IconName } from "@/components/ui";

function SectionTitle({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <Icon name={icon} size={17} className="text-subtle" />
      {children}
    </span>
  );
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
}

export default async function PublishingPage() {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  const now = agentNow(s);
  const settings = s.core.settings;
  const posts = s.core.posts.filter((p) => p.kind !== "gbp_update");
  const videoIds = new Set(s.content.media.filter((m) => m.kind === "reel_out" || m.kind === "clip").map((m) => m.id));
  const isVideo = (p: Post) => p.kind === "reel" || videoIds.has(p.mediaIds[0]);
  const notes = new Map((s.publishing.postNotes ?? []).filter((n) => n.open).map((n) => [n.postId, n.note]));

  const failed = posts.filter((p) => p.status === "failed" && p.channelPublish);
  const upcoming = posts
    .filter((p) => p.status === "scheduled" || p.status === "awaiting_approval")
    .sort((a, b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""));
  const published = posts
    .filter((p) => p.status === "published")
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  const drafts = posts.filter((p) => p.status === "draft");
  const reach = published.reduce((sum, p) => sum + (p.metrics?.reach ?? 0), 0);

  const byDay = new Map<string, Post[]>();
  for (const p of upcoming) {
    const k = p.scheduledFor ? istDayKey(new Date(p.scheduledFor)) : "unscheduled";
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }

  const ads = s.publishing.ads;
  const today = spentOnDayInr(ads, istDayKey(now));
  const month = spentInMonthInr(ads, istMonthKey(now));
  const postById = new Map(s.core.posts.map((p) => [p.id, p]));
  const anyConnected = s.publishing.connections.some((c) => c.status === "connected");

  return (
    <div className="space-y-8">
      <AutoRefresh active={hasPendingChannels(posts)} />
      <PageHeader
        eyebrow="Autopilot"
        title="Posts & Ads"
        description="What your agent has planned, what went out, how it's doing, and every rupee spent on ads."
        actions={
          <ButtonLink href="/publishing/compose" variant="primary" icon="edit">
            New post (all channels)
          </ButtonLink>
        }
      />
      {!anyConnected && (
        <p className="card-quiet flex items-center gap-2 px-4 py-3 text-sm text-ink-2">
          <Icon name="plug" size={16} className="shrink-0 text-subtle" />
          <span>
            Posting is simulated for now.{" "}
            <Link href="/connections" className="link">
              Connect your accounts
            </Link>{" "}
            to see them here.
          </span>
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Posted" value={published.length} />
        <Stat label="Coming up" value={upcoming.length} />
        <Stat label="Need your OK" value={upcoming.filter((p) => p.status === "awaiting_approval").length} />
        <Stat label="People reached" value={reach} />
      </section>

      <section className="space-y-3">
        <SectionHeader title={<SectionTitle icon="calendar">Coming up</SectionTitle>} className="mb-0" />
        {upcoming.length === 0 ? (
          <EmptyState icon="calendar" title="Nothing scheduled yet">
            When your agent makes posts from your photos, they&apos;ll be planned here for the best evening times (7–9 pm).
          </EmptyState>
        ) : (
          [...byDay.entries()].map(([day, list]) => (
            <div key={day} className="space-y-2">
              <h3 className="eyebrow">
                {day === "unscheduled" ? "No time yet" : dayLabel(list[0].scheduledFor!)}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((p) => (
                  <PostCard key={p.id} post={p} isVideo={isVideo(p)}>
                    <ChannelStatuses post={p} retry={retryChannelAction} />
                  </PostCard>
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {failed.length > 0 && (
        <section className="space-y-3">
          <SectionHeader title={<SectionTitle icon="alert">Didn&apos;t go out</SectionTitle>} className="mb-0" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {failed.map((p) => (
              <PostCard key={p.id} post={p} isVideo={isVideo(p)}>
                <ChannelStatuses post={p} retry={retryChannelAction} />
              </PostCard>
            ))}
          </div>
        </section>
      )}

      {drafts.length > 0 && (
        <section className="space-y-3">
          <SectionHeader title={<SectionTitle icon="edit">Drafts</SectionTitle>} className="mb-0" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {drafts.map((p) => (
              <PostCard key={p.id} post={p} isVideo={isVideo(p)} note={notes.get(p.id)}>
                {notes.has(p.id) && (
                  <ActionButton action={scheduleAnyway.bind(null, p.id)} variant="ghost" pendingText="Scheduling…">
                    Post it as it is
                  </ActionButton>
                )}
              </PostCard>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <SectionHeader title={<SectionTitle icon="check">Posted</SectionTitle>} className="mb-0" />
        {published.length === 0 ? (
          <div className="card-quiet p-5 text-center text-sm text-muted">No posts have gone out yet.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {published.map((p) => (
              <PostCard key={p.id} post={p} isVideo={isVideo(p)}>
                <ChannelStatuses post={p} retry={retryChannelAction} />
              </PostCard>
            ))}
          </div>
        )}
      </section>

      <section id="ads" className="scroll-mt-6 space-y-3">
        <SectionHeader title={<SectionTitle icon="megaphone">Ads</SectionTitle>} className="mb-0" />
        <div className="card space-y-4 p-5 sm:p-6">
          <BudgetBar label={`Today (${formatIst(now).split(",")[0]})`} spent={today} cap={settings.adDailyMaxInr} />
          <BudgetBar label="This month" spent={month} cap={settings.adMonthlyMaxInr} />
          <p className="text-xs text-muted">
            These caps are hard limits: your agent can never spend more. Change them in{" "}
            <Link href="/settings" className="link">
              Settings
            </Link>
            .
          </p>
        </div>
        {ads.length === 0 ? (
          <EmptyState icon="megaphone" title="No ads yet">
            Once a post does well, your agent suggests boosting it to people near {user.onboarding.city || "you"}.
          </EmptyState>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-surface-2/60 text-xs font-medium text-muted">
                <tr>
                  <th className="p-3">Post</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Budget</th>
                  <th className="p-3">Spent</th>
                  <th className="p-3">Reached</th>
                  <th className="p-3">Clicks</th>
                  <th className="p-3">Messages</th>
                </tr>
              </thead>
              <tbody>
                {ads.map((a) => {
                  const p = postById.get(a.postId);
                  return (
                    <tr key={a.id} id={`ad-${a.id}`} className="scroll-mt-6 border-b border-line align-top last:border-0 target:bg-brand-soft">
                      <td className="p-3">
                        <Link href={`#post-${a.postId}`} className="line-clamp-1 font-medium hover:underline">
                          {p?.caption.split("\n")[0] ?? "Post"}
                        </Link>
                        <p className="text-xs text-muted">{a.audience}</p>
                        {a.pausedReason && a.status === "paused" && <p className="mt-1 text-xs">{a.pausedReason}</p>}
                      </td>
                      <td className="p-3">
                        <Badge status={a.status} ad />
                        {a.status === "awaiting_approval" && (
                          <Link href="/approvals" className="link mt-1 block text-xs">
                            Review
                          </Link>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        ₹{a.dailyBudgetInr}/day
                        {a.plannedDays && <p className="text-xs text-muted">{a.plannedDays} days</p>}
                      </td>
                      <td className="tabular p-3 whitespace-nowrap font-semibold">₹{Math.round(a.spendInr).toLocaleString("en-IN")}</td>
                      <td className="p-3">{a.results.reach.toLocaleString("en-IN")}</td>
                      <td className="p-3">{a.results.clicks.toLocaleString("en-IN")}</td>
                      <td className="p-3">{a.results.messages.toLocaleString("en-IN")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="card-quiet p-4 text-sm sm:px-5">
        <summary className="cursor-pointer font-semibold text-ink-2">Run a step now</summary>
        <p className="mt-2 text-xs text-muted">Your agent does these on its own schedule. Use these buttons to see a step happen right away.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton action={runStep.bind(null, TOOL.schedulePosts)} variant="ghost">Plan drafts</ActionButton>
          <ActionButton action={runStep.bind(null, TOOL.publishDuePosts)} variant="ghost">Publish due posts</ActionButton>
          <ActionButton action={runStep.bind(null, TOOL.collectMetrics)} variant="ghost">Refresh numbers</ActionButton>
          <ActionButton action={runStep.bind(null, TOOL.boostBestPost)} variant="ghost">Suggest an ad</ActionButton>
          <ActionButton action={runStep.bind(null, TOOL.optimizeAds)} variant="ghost">Update ads</ActionButton>
        </div>
      </details>
    </div>
  );
}
