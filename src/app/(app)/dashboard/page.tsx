import Link from "next/link";
import { requireUser } from "@/lib/session";
import { daysUntil, upcomingFestivals } from "@/lib/festivals";
import { Checklist } from "./checklist";
import { PageHeader, SectionHeader } from "@/components/ui/PageHeader";

export default async function Dashboard() {
  const user = await requireUser();
  const p = user.profile!;
  const name = user.chosenName || user.onboarding.businessName || "your brand";

  const steps = [
    { key: "profile", label: "Create your brand profile", done: true, href: "/dashboard" },
    { key: "kit", label: "Pick a name, logo & colours", done: !!user.brandKit, href: "/brand-kit" },
    { key: "insta", label: "Set up Instagram Business account", done: !!user.checklist.insta, href: "/guides#instagram" },
    { key: "fb", label: "Create Facebook Page & Meta Business Suite", done: !!user.checklist.fb, href: "/guides#facebook" },
    { key: "whatsapp", label: "Set up WhatsApp Business", done: !!user.checklist.whatsapp, href: "/guides#whatsapp" },
    { key: "calendar", label: "Generate your 30-day content plan", done: !!user.calendar, href: "/calendar" },
    { key: "playbook", label: "Study the big brands in your category", done: !!user.checklist.playbook, href: "/playbook" },
  ];
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  const festivals = upcomingFestivals(new Date(), 45).slice(0, 3);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Your brand"
        title={<>Namaste, {user.onboarding.ownerName}</>}
        description={<>Let&apos;s get {name} its first online customers.</>}
      />

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <div
            className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(var(--brand) ${pct * 3.6}deg, var(--surface-2) 0deg)` }}
            aria-hidden="true"
          >
            <span className="tabular flex h-[68px] w-[68px] items-center justify-center rounded-full bg-surface font-display text-xl font-semibold text-foreground">
              {pct}%
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">You&apos;re {pct}% ready to sell online</h2>
            <p className="mt-0.5 text-sm text-muted">
              <span className="tabular">
                {done} of {steps.length}
              </span>{" "}
              steps done. Finish the rest and your agent can do much more for you.
            </p>
          </div>
        </div>
        <div className="border-t border-line px-5 sm:px-6">
          <Checklist steps={steps} />
        </div>
      </section>

      {festivals.length > 0 && (
        <section>
          <SectionHeader
            title="Festival radar"
            description="Plan ahead: these are built into your content calendar."
            actions={
              <Link href="/calendar" className="link text-sm">
                Open calendar
              </Link>
            }
          />
          <div className="grid gap-3 sm:grid-cols-3">
            {festivals.map((f) => {
              const d = daysUntil(f.date);
              return (
                <div key={f.date} className="card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`badge ${d <= 7 ? "badge-brand" : ""}`}>{d <= 0 ? "Today" : `In ${d} days`}</span>
                    <span className="tabular text-xs text-subtle">
                      {f.date}
                      {f.verify && " (to verify)"}
                    </span>
                  </div>
                  <p className="mt-3 font-display text-lg font-semibold tracking-[-0.02em] text-foreground">{f.name}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{f.angle}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <p className="eyebrow">Your brand profile</p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{p.summary}</p>
          <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
            <div className="py-3">
              <dt className="text-xs font-medium text-muted">What makes you different</dt>
              <dd className="mt-0.5 text-foreground">{p.usp}</dd>
            </div>
            <div className="py-3">
              <dt className="text-xs font-medium text-muted">Tone of voice</dt>
              <dd className="mt-0.5 text-foreground">{p.tone}</dd>
            </div>
            <div className="py-3">
              <dt className="text-xs font-medium text-muted">Price position</dt>
              <dd className="mt-0.5 capitalize text-foreground">{p.pricePosition}</dd>
            </div>
            <div className="pt-3">
              <dt className="text-xs font-medium text-muted">What to post about</dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {p.contentPillars.map((c) => (
                  <span key={c} className="badge badge-brand">
                    {c}
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </div>

        <div className="card p-5 sm:p-6">
          <p className="eyebrow">Your ideal customer</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft font-display text-lg font-semibold text-accent">
              {p.persona.name.slice(0, 1)}
            </div>
            <div>
              <p className="font-semibold text-foreground">{p.persona.name}</p>
              <p className="text-xs text-muted">Age {p.persona.age}</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ink-2">{p.persona.description}</p>
          <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-muted">What bothers them</p>
              <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
                {p.persona.painPoints.map((x) => (
                  <li key={x} className="flex gap-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Where to find them</p>
              <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
                {p.persona.whereTheyAreOnline.map((x) => (
                  <li key={x} className="flex gap-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand/70" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <p className="eyebrow">Do this week</p>
        <ol className="mt-4 space-y-3">
          {p.firstSteps.map((s, i) => (
            <li key={s} className="flex gap-3 text-sm leading-relaxed text-ink-2">
              <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-white">
                {i + 1}
              </span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
