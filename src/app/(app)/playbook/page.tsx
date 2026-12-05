import { requireUser } from "@/lib/session";
import { getPlaybook } from "@/lib/db";
import { aiMode } from "@/lib/ai/provider";
import { COSTS } from "@/lib/plans";
import { ResearchForm } from "./research-form";

export default async function PlaybookPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await requireUser();
  const category = (await searchParams).c ?? user.onboarding.category;
  const book = await getPlaybook(category);
  const mode = aiMode();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">📚 Brand Playbooks</h1>
        <p className="mt-1 text-muted">
          How the biggest brands in your category grew, what they got wrong, and what you can copy this week.
        </p>
      </header>

      <ResearchForm defaultCategory={category} cost={COSTS.playbookNewCategory} hasBook={!!book} />

      {!book ? (
        <div className="card p-10 text-center text-muted">
          <p className="text-4xl">🔍</p>
          <p className="mt-3">
            No playbook for &ldquo;{category}&rdquo; yet. Research it once and it&apos;s saved for everyone.
            {mode === "mock" && " (In mock mode, try “spices”.)"}
          </p>
        </div>
      ) : (
        <>
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-xs text-muted">
            ⚠️ Written from public information to help you learn. Check important facts before quoting them.
          </p>

          {book.brands.map((b) => (
            <article key={b.name} className="card overflow-hidden">
              <div className="border-b border-line bg-brand-soft/60 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">{b.name}</h2>
                  <span className="text-sm text-muted">
                    Founded {b.founded} · {b.origin}
                  </span>
                </div>
                <p className="mt-1 text-sm">{b.oneLiner}</p>
              </div>

              <div className="p-5">
                <h3 className="text-sm font-semibold text-muted">The journey</h3>
                <ol className="relative mt-3 space-y-4 border-l-2 border-accent/50 pl-5">
                  {b.timeline.map((t, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-accent" />
                      <p className="text-xs font-bold text-brand">{t.when}</p>
                      <p className="text-sm">{t.event}</p>
                    </li>
                  ))}
                </ol>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <Column title="✅ What they did right" items={b.didRight} tone="ok" />
                  <Column title="⚠️ Mistakes & lessons" items={b.mistakes} tone="bad" />
                  <Column title="🎯 Copy this for your brand" items={b.copyThis} tone="brand" />
                </div>
              </div>
            </article>
          ))}

          <section className="card p-5">
            <h2 className="font-semibold">🧠 What all the winners have in common</h2>
            <ol className="mt-3 grid gap-3 sm:grid-cols-2">
              {book.patterns.map((p, i) => (
                <li key={p} className="flex gap-3 rounded-xl bg-brand-soft p-4 text-sm">
                  <span className="font-display text-2xl font-bold text-brand">{i + 1}</span>
                  {p}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

function Column({ title, items, tone }: { title: string; items: string[]; tone: "ok" | "bad" | "brand" }) {
  const bg = { ok: "bg-ok/10", bad: "bg-red-50", brand: "bg-brand-soft" }[tone];
  return (
    <div className={`rounded-xl p-4 ${bg}`}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
