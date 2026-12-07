import { requireUser } from "@/lib/session";
import { COSTS } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { generateCalendar } from "@/app/actions";
import Link from "next/link";
import { PostCard } from "./post-card";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import type { Post } from "@/lib/types/core";
import { formatIst, istDayKey } from "@/connectors/ist";
import { Badge } from "@/components/publishing/bits";
import { ChannelStatuses, hasPendingChannels } from "@/components/publishing/ChannelStatuses";
import { AutoRefresh } from "@/components/publishing/compose/AutoRefresh";
import { retryChannelAction } from "../publishing/compose/actions";
import { ButtonLink, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { CHANNEL_LABEL } from "@/components/publishing/channel-icons";

export default async function CalendarPage() {
  const user = await requireUser();
  const cal = user.calendar;
  const reels = cal?.posts.filter((p) => p.format === "Reel").length ?? 0;
  const fests = cal?.posts.filter((p) => p.festival).length ?? 0;
  const s = await getAutopilot(user.id);
  const now = agentNow(s);
  const since = now.getTime() - 7 * 86_400_000;
  const when = (p: Post) => p.publishedAt ?? p.scheduledFor ?? p.createdAt;
  // Real posts: last 7 days and everything coming up, with one status per channel.
  const real = s.core.posts
    .filter((p) => p.kind !== "gbp_update" && ["scheduled", "awaiting_approval", "published", "failed"].includes(p.status))
    .filter((p) => new Date(when(p)).getTime() >= since)
    .sort((a, b) => when(a).localeCompare(when(b)));
  const byDay = new Map<string, Post[]>();
  for (const p of real) {
    const k = istDayKey(new Date(when(p)));
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Your brand"
        title="Content Calendar"
        description="30 days of posts: what to shoot, what to write, which hashtags and when to post."
        actions={
          <ActionButton action={generateCalendar} cost={COSTS.calendar} pendingText="Planning 30 days…" variant={cal ? "ghost" : "primary"}>
            {cal ? "New 30-day plan" : "Plan my next 30 days"}
          </ActionButton>
        }
      />

      <AutoRefresh active={hasPendingChannels(real)} />
      <section className="space-y-3" aria-labelledby="real-posts">
        <SectionHeader
          className="mb-0"
          title={<span id="real-posts">Scheduled &amp; posted</span>}
          description="The last 7 days and everything coming up, with a status for each channel."
          actions={
            <ButtonLink href="/publishing/compose" variant="ghost" size="sm" icon="edit">
              New post
            </ButtonLink>
          }
        />
        {real.length === 0 ? (
          <p className="card-quiet p-4 text-sm text-muted">Nothing scheduled yet. Press &ldquo;Post this&rdquo; on an idea below, or write a new post.</p>
        ) : (
          <div className="space-y-3">
            {[...byDay.entries()].map(([day, list]) => (
              <div key={day} className="card p-3 sm:p-4">
                <h3 className="eyebrow mb-2.5">
                  {new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" })}
                  {day === istDayKey(now) && " · today"}
                </h3>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((p) => (
                    <li key={p.id} className="space-y-2 rounded-xl border border-line p-2.5" id={`cal-post-${p.id}`}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="tabular text-muted">{formatIst(when(p)).split(", ").slice(-1)[0]} · {p.kind}</span>
                        <Badge status={p.status} />
                      </div>
                      <Link href={`/publishing#post-${p.id}`} className="line-clamp-2 text-sm hover:underline">
                        {p.caption.split("\n")[0] || "(no caption)"}
                      </Link>
                      {p.channelPublish ? (
                        <ChannelStatuses post={p} retry={retryChannelAction} />
                      ) : (
                        <p className="text-xs text-muted">{p.channels.map((c) => CHANNEL_LABEL[c]).join(" · ")}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {!cal ? (
        <EmptyState icon="calendar" tone="brand" title="Plan a month of posts in one go">
          Get a full month of post ideas with captions in your language, including festival posts.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Posts" value={cal.posts.length} />
            <Stat label="Reels" value={reels} />
            <Stat label="Festival posts" value={fests} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cal.posts.map((p) => (
              <PostCard key={p.day} post={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="tabular mt-2 font-display text-[1.75rem] font-semibold leading-none text-foreground">{value}</p>
    </div>
  );
}
