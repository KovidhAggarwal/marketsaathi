import type { WeeklyReport } from "@/lib/types/intel";
import { fmt, inr, shortDate, weekdayShort } from "@/lib/seo/format";
import { Bar, SectionTitle, Stat } from "./parts";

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
      <div className="card bg-brand-soft p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">Week of {weekLabel(r)}</p>
        <p className="mt-2 font-display text-2xl font-bold leading-snug sm:text-3xl">{r.headline}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon="👀" label="People reached" value={fmt(m.reach)} sub={`${m.postsPublished} post${m.postsPublished === 1 ? "" : "s"} · ${fmt(m.likes)} likes`} />
        <Stat icon="💬" label="Messages" value={fmt(m.messages)} sub={`${m.newContacts} new contacts · ${m.hotLeads} hot leads`} />
        <Stat icon="🛒" label="Orders" value={fmt(m.orders)} sub={`${inr(m.revenueInr)} sales`} />
        <Stat icon="📍" label="Google views" value={fmt(m.gbpViews)} sub={`${fmt(m.gbpCalls)} calls · ${fmt(m.gbpDirections)} directions`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <SectionTitle>Reach by day</SectionTitle>
          {days.some((d) => d.reach > 0) ? (
            <div className="flex h-40 items-end gap-2">
              {days.map((d) => (
                <div key={d.day} className="flex h-full flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] text-muted">{d.reach ? fmt(d.reach) : ""}</span>
                  <div className="flex w-full flex-1 items-end">
                    <div className="w-full rounded-t-md bg-brand" style={{ height: `${Math.max(3, (d.reach / maxDay) * 100)}%`, opacity: d.reach ? 1 : 0.15 }} />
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

        <section className="card space-y-4 p-5">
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
          <p className="text-sm">
            ⭐ Google rating: <strong>{m.avgRating ? m.avgRating.toFixed(1) : "–"}</strong>
            {m.newReviews > 0 && <span className="text-muted"> · {m.newReviews} new review{m.newReviews === 1 ? "" : "s"}</span>}
          </p>
        </section>
      </div>

      {r.topPosts && r.topPosts.length > 0 && (
        <section className="card space-y-3 p-5">
          <SectionTitle>Best posts</SectionTitle>
          {r.topPosts.map((p, i) => (
            <Bar key={p.id} label={`${i + 1}. ${p.caption}`} right={`${fmt(p.reach)} people`} value={p.reach} max={r.topPosts![0].reach || 1} tone={i === 0 ? "brand" : "accent"} />
          ))}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <ListCard title="🎉 Wins" items={r.wins} />
        <ListCard title="💡 What we learned" items={r.learnings} />
        <ListCard title="📅 Next week" items={r.nextWeekPlan} />
      </div>
    </div>
  );
}

function ListCard({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="card p-5">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-brand">•</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
