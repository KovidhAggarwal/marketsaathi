import type { WeeklyReport } from "@/lib/types/intel";
import { fmt, inr, shortDate, weekdayShort } from "@/lib/seo/format";
import { Bar, SectionTitle } from "./parts";
import { Icon, type IconName } from "@/components/ui/Icon";
import { StatTile } from "@/components/ui/StatTile";

export function weekLabel(r: WeeklyReport) {
  return `${shortDate(r.weekStart)} – ${r.weekEnd ? shortDate(r.weekEnd) : ""}`;
}

/** The latest weekly report, big and easy to read. */
export function ReportView({ report: r }: { report: WeeklyReport }) {
  const m = r.metrics;
  const days = r.dailyReach ?? [];
  const maxDay = Math.max(1, ...days.map((d) => d.reach));
  const adPct = m.adCapInr ? Math.round((m.adSpendInr / m.adCapInr) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="card relative overflow-hidden p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(197,63,11,0.12),transparent_65%)]"
        />
        <p className="eyebrow relative !text-brand">Week of {weekLabel(r)}</p>
        <p className="relative mt-3 max-w-2xl font-display text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground sm:text-[2.1rem]">
          {r.headline}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon="eye" label="People reached" value={fmt(m.reach)} sub={`${m.postsPublished} post${m.postsPublished === 1 ? "" : "s"} · ${fmt(m.likes)} likes`} />
        <StatTile icon="chat" label="Messages" value={fmt(m.messages)} sub={`${m.newContacts} new contacts · ${m.hotLeads} hot leads`} />
        <StatTile icon="cart" label="Orders" value={fmt(m.orders)} sub={`${inr(m.revenueInr)} sales`} />
        <StatTile icon="pin" label="Google views" value={fmt(m.gbpViews)} sub={`${fmt(m.gbpCalls)} calls · ${fmt(m.gbpDirections)} directions`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-4 p-5 sm:p-6">
          <SectionTitle>Reach by day</SectionTitle>
          {days.some((d) => d.reach > 0) ? (
            <div className="flex h-40 items-end gap-2">
              {days.map((d) => (
                <div key={d.day} className="flex h-full flex-1 flex-col items-center gap-1">
                  <span className="tabular text-[10px] text-muted">{d.reach ? fmt(d.reach) : ""}</span>
                  <div className="flex w-full flex-1 items-end">
                    <div className="w-full rounded-md bg-brand" style={{ height: `${Math.max(3, (d.reach / maxDay) * 100)}%`, opacity: d.reach ? 0.9 : 0.12 }} />
                  </div>
                  <span className="text-xs text-muted">{weekdayShort(d.day)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No posts went out this week.</p>
          )}
          <p className="text-xs text-muted">People reached by the posts published each day.</p>
        </section>

        <section className="card space-y-4 p-5 sm:p-6">
          <SectionTitle>Money</SectionTitle>
          <Bar
            label="Ad spend this week"
            right={`${inr(m.adSpendInr)} of ${inr(m.adCapInr)}`}
            value={m.adSpendInr}
            max={m.adCapInr}
            tone={adPct > 95 ? "accent" : "ok"}
          />
          <p className="text-xs text-muted">
            Your limit: {inr(m.adCapInr / 7)}/day and {inr(m.adMonthlyCapInr)}/month. The agent can never spend more.
          </p>
          <Bar label="Sales this week" right={inr(m.revenueInr)} value={m.revenueInr} max={Math.max(m.revenueInr, m.adSpendInr, 1)} tone="brand" />
          {m.adSpendInr > 0 && m.revenueInr > 0 && (
            <p className="text-sm">
              Every <strong>₹1</strong> on ads came with about <strong>{inr(m.revenueInr / m.adSpendInr)}</strong> in sales.
            </p>
          )}
          <p className="flex items-center gap-1.5 border-t border-line pt-4 text-sm text-ink-2">
            <Icon name="star" size={15} className="text-accent" /> Google rating: <strong className="text-foreground">{m.avgRating ? m.avgRating.toFixed(1) : "–"}</strong>
            {m.newReviews > 0 && <span className="text-muted"> · {m.newReviews} new review{m.newReviews === 1 ? "" : "s"}</span>}
          </p>
        </section>
      </div>

      {r.topPosts && r.topPosts.length > 0 && (
        <section className="card space-y-4 p-5 sm:p-6">
          <SectionTitle>Best posts</SectionTitle>
          {r.topPosts.map((p, i) => (
            <Bar key={p.id} label={`${i + 1}. ${p.caption}`} right={`${fmt(p.reach)} people`} value={p.reach} max={r.topPosts![0].reach || 1} tone={i === 0 ? "brand" : "accent"} />
          ))}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <ListCard icon="star" title="Wins" items={r.wins} />
        <ListCard icon="bulb" title="What we learned" items={r.learnings} />
        <ListCard icon="calendar" title="Next week" items={r.nextWeekPlan} />
      </div>
    </div>
  );
}

function ListCard({ title, items, icon }: { title: string; items: string[]; icon: IconName }) {
  return (
    <section className="card p-5 sm:p-6">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-2 text-ink-2">
          <Icon name={icon} size={14} />
        </span>
        {title}
      </h3>
      <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-2">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand/70" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
