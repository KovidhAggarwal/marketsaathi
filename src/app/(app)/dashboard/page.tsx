import Link from "next/link";
import { requireUser } from "@/lib/session";
import { daysUntil, upcomingFestivals } from "@/lib/festivals";
import { Checklist } from "./checklist";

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
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">Namaste, {user.onboarding.ownerName} 👋</h1>
        <p className="mt-1 text-muted">Let&apos;s get {name} its first online customers.</p>
      </header>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">You&apos;re {pct}% ready to sell online</h2>
          <span className="text-sm text-muted">
            {done}/{steps.length} steps
          </span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-brand-soft">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
        </div>
        <Checklist steps={steps} />
      </section>

      {festivals.length > 0 && (
        <section className="card p-5">
          <h2 className="font-semibold">📣 Festival radar: plan ahead</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {festivals.map((f) => {
              const d = daysUntil(f.date);
              return (
                <div key={f.date} className="rounded-xl bg-brand-soft p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                    {d <= 0 ? "Today" : `In ${d} days`} · {f.date}
                    {f.verify && " (date to verify)"}
                  </p>
                  <p className="mt-1 font-semibold">{f.name}</p>
                  <p className="mt-1 text-sm text-muted">{f.angle}</p>
                </div>
              );
            })}
          </div>
          <Link href="/calendar" className="mt-3 inline-block text-sm font-medium text-brand">
            These are built into your content calendar →
          </Link>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-semibold">Your brand profile</h2>
          <p className="mt-2 text-sm">{p.summary}</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="font-medium text-muted">What makes you different</dt>
              <dd>{p.usp}</dd>
            </div>
            <div>
              <dt className="font-medium text-muted">Tone of voice</dt>
              <dd>{p.tone}</dd>
            </div>
            <div>
              <dt className="font-medium text-muted">Price position</dt>
              <dd className="capitalize">{p.pricePosition}</dd>
            </div>
            <div>
              <dt className="font-medium text-muted">What to post about</dt>
              <dd className="mt-1 flex flex-wrap gap-2">
                {p.contentPillars.map((c) => (
                  <span key={c} className="rounded-full bg-brand-soft px-2.5 py-1 text-xs">
                    {c}
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold">Your ideal customer</h2>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/20 text-2xl">👩</div>
            <div>
              <p className="font-semibold">{p.persona.name}</p>
              <p className="text-xs text-muted">Age {p.persona.age}</p>
            </div>
          </div>
          <p className="mt-3 text-sm">{p.persona.description}</p>
          <p className="mt-3 text-sm font-medium text-muted">What bothers them</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {p.persona.painPoints.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-medium text-muted">Where to find them</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {p.persona.whereTheyAreOnline.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">✅ Do this week</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
          {p.firstSteps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
