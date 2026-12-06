import { daysUntil, upcomingFestivals } from "@/lib/festivals";

const WINDOW = 60;

/** Next 60 days of marketing moments on a simple timeline. Server component. */
export function FestivalRadar({ now, focus }: { now: Date; focus?: string }) {
  const items = upcomingFestivals(now, WINDOW)
    .map((f) => ({ ...f, days: daysUntil(f.date, now) }))
    .filter((f) => f.days >= 0);

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">Festival radar: next {WINDOW} days</h2>
        <span className="text-xs text-muted">Start campaigns 2–3 weeks before</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No big festivals in the next {WINDOW} days. A good time for everyday and seasonal offers.</p>
      ) : (
        <>
          {/* Timeline bar (hidden on very small screens, where the list below is enough). */}
          <div className="relative mt-5 hidden h-10 sm:block" aria-hidden>
            <div className="absolute inset-x-0 top-4 h-1.5 rounded-full bg-surface-2" />
            <div className="absolute top-4 h-1.5 rounded-l-full bg-accent/40" style={{ left: 0, width: `${(21 / WINDOW) * 100}%` }} />
            <span className="absolute -top-1 left-0 text-[10px] font-semibold uppercase text-brand">Today</span>
            {items.map((f) => (
              <span
                key={f.date}
                title={`${f.name}: ${f.days} days`}
                className={`absolute top-2.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-surface ${f.name === focus ? "bg-brand" : "bg-accent"}`}
                style={{ left: `${Math.min(100, (f.days / WINDOW) * 100)}%` }}
              />
            ))}
            <span className="absolute -top-1 right-0 text-[10px] text-muted">+{WINDOW}d</span>
          </div>

          <ol className="mt-3 space-y-2">
            {items.map((f) => (
              <li
                key={f.date}
                className={`flex gap-3 rounded-xl p-3 ${f.name === focus ? "bg-brand-soft/70 ring-1 ring-brand/25" : "border border-line"}`}
              >
                <div className="w-14 shrink-0 text-center">
                  <p className="tabular font-display text-2xl font-semibold leading-none text-foreground">{f.days}</p>
                  <p className="text-[10px] uppercase text-muted">{f.days === 1 ? "day" : "days"}</p>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {f.name}
                    {f.name === focus && <span className="badge badge-brand ml-2 align-middle">Next campaign</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {new Date(f.date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · {f.regions}
                    {f.verify && " · date to verify"}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{f.angle}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
