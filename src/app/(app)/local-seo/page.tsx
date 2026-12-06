import { ActionButton } from "@/components/ActionButton";
import { ReviewList } from "@/components/seo/ReviewList";
import { Bar, SectionTitle, SimBadge, Stars } from "@/components/seo/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatTile } from "@/components/ui/StatTile";
import { Icon } from "@/components/ui/Icon";
import { completeness } from "@/lib/seo/profile";
import { fmt, shortDate } from "@/lib/seo/format";
import { istDate } from "@/lib/seo/time";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow, pendingTasks } from "@/lib/store/core";
import { requireUser } from "@/lib/session";
import { answerGbpTask, checkReviewsNow, updateGoogleNow } from "./actions";

export const dynamic = "force-dynamic";

export default async function LocalSeoPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const g = state.intel.google;
  const now = agentNow(state);

  if (!g) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Autopilot" title="Google & Local" />
        <EmptyState
          icon="pin"
          tone="brand"
          title="Get found on Google Maps and Search"
          action={
            <ActionButton action={updateGoogleNow} pendingText="Setting up…" className="flex flex-col items-center">
              Set up my Google profile
            </ActionButton>
          }
        >
          The agent keeps your Google Business Profile complete, posts your offers and festival hours, and replies to every
          review. (Simulated until Google approves the app.)
        </EmptyState>
      </div>
    );
  }

  const check = completeness(g, state, now);
  const tasks = pendingTasks(state, "approve_gbp_update");
  const flagged = g.reviews.filter((r) => r.flagged).length;
  const today = istDate(now);
  const upcomingHours = g.specialHours.filter((h) => h.date >= today);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Autopilot"
        title="Google & Local"
        description="Your Google Business Profile, kept fresh by the agent."
        actions={
          <>
            <ActionButton action={updateGoogleNow} variant="ghost" pendingText="Updating…">
              Update profile now
            </ActionButton>
            <ActionButton action={checkReviewsNow} variant="ghost" pendingText="Checking…">
              Check new reviews
            </ActionButton>
          </>
        }
      />

      {tasks.length > 0 && (
        <section className="space-y-3">
          {tasks.map((t) => (
            <div key={t.id} className="card p-5 ring-1 ring-accent/25 sm:p-6">
              <span className="badge badge-warn">
                <Icon name="hand" size={12} /> Waiting for your OK
              </span>
              <p className="mt-3 text-[17px] font-semibold tracking-[-0.01em] text-foreground">{t.title}</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-muted">{t.description}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton action={answerGbpTask.bind(null, t.id, true)} pendingText="Posting…">
                  Approve
                </ActionButton>
                <ActionButton action={answerGbpTask.bind(null, t.id, false)} variant="ghost" pendingText="Skipping…">
                  Skip
                </ActionButton>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        {/* Profile card */}
        <section className="card overflow-hidden">
          <div className="h-20 bg-[linear-gradient(120deg,#7a2a07,var(--brand)_45%,#f6b23c)]" />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-semibold text-foreground">{g.name}</h2>
                <p className="text-sm text-muted">
                  {g.category} · {g.city}
                </p>
                <p className="mt-1 flex items-center gap-2 text-sm">
                  <strong>{g.rating.toFixed(1)}</strong> <Stars rating={g.rating} size="text-sm" />
                  <span className="text-muted">({g.reviewCount} reviews)</span>
                </p>
              </div>
              {g.simulated && <SimBadge />}
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="clock" size={13} /> Hours</p>
                <p>{g.hours}</p>
                {upcomingHours.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {upcomingHours.map((h) => (
                      <li key={h.date} className="text-brand">
                        {shortDate(h.date)} ({h.label}): {h.hours}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="phone" size={13} /> Contact</p>
                <p>{g.phone ?? <span className="text-muted">No number yet</span>}</p>
                {g.website && <p className="truncate text-brand">{g.website}</p>}
                <p className="text-xs text-muted">{g.photoCount} photo{g.photoCount === 1 ? "" : "s"}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-muted">About</p>
              <p className="text-sm">{g.description || <span className="text-muted">No description yet. The agent will write one.</span>}</p>
            </div>

            {g.attributes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {g.attributes.map((a) => (
                  <span key={a} className="badge badge-outline">
                    <Icon name="check" size={11} strokeWidth={2.5} /> {a}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Completeness */}
        <section className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-baseline justify-between">
            <SectionTitle>Profile strength</SectionTitle>
            <span className="tabular font-display text-3xl font-semibold text-foreground">{check.score}%</span>
          </div>
          <Bar value={check.score} max={100} tone={check.score >= 80 ? "ok" : "brand"} />
          <ul className="space-y-2">
            {check.items.map((i) => (
              <li key={i.key} className="flex gap-2 text-sm">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    i.done ? "border-ok bg-ok text-white" : "border-line-strong bg-surface"
                  }`}
                >
                  {i.done && <Icon name="check" size={11} strokeWidth={2.75} />}
                </span>
                <div>
                  <p className={i.done ? "text-muted" : "font-medium text-foreground"}>{i.label}</p>
                  {!i.done && (
                    <p className="text-xs text-muted">
                      <span className={i.fixBy === "owner" ? "font-semibold text-brand" : "font-semibold text-ok"}>
                        {i.fixBy === "owner" ? "You: " : "Agent: "}
                      </span>
                      {i.tip}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Insights */}
      <section className="space-y-3">
        <SectionTitle>People who found you on Google</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon="eye" label="Profile views" value={fmt(g.stats.views)} />
          <StatTile icon="phone" label="Calls" value={fmt(g.stats.calls)} />
          <StatTile icon="pin" label="Direction requests" value={fmt(g.stats.directions)} />
          <StatTile icon="arrowUpRight" label="Link clicks" value={fmt(g.stats.websiteClicks)} />
        </div>
        <p className="text-xs text-muted">Totals since the agent took over. Every new Google post brings more views.</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Posts */}
        <section className="space-y-3">
          <SectionTitle>Google posts</SectionTitle>
          {g.posts.length === 0 ? (
            <p className="card-quiet px-5 py-6 text-sm text-muted">No Google posts yet. The agent posts your festival offers here.</p>
          ) : (
            <ul className="space-y-3">
              {g.posts.map((p) => (
                <li key={p.id} className="card p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">{p.title}</p>
                    <span
                      className={`badge ${
                        p.status === "published" ? "badge-ok" : p.status === "rejected" ? "badge-outline" : "badge-warn"
                      }`}
                    >
                      {p.status === "published" ? `Live · ${shortDate(p.publishedAt!)}` : p.status === "rejected" ? "Skipped" : "Waiting for OK"}
                    </span>
                  </div>
                  {p.offer && <p className="mt-2"><span className="badge badge-brand">Offer: {p.offer}</span></p>}
                  <p className="mt-2 text-sm leading-relaxed text-muted">{p.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Reviews */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <SectionTitle>Reviews</SectionTitle>
            {flagged > 0 && <span className="badge badge-danger">{flagged} need your attention</span>}
          </div>
          <ReviewList reviews={g.reviews} />
        </section>
      </div>
    </div>
  );
}
