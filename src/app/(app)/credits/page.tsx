import { requireUser } from "@/lib/session";
import { COSTS, PLANS, TOP_UP } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { testChangePlan, testTopUp } from "@/app/actions";
import type { PlanId } from "@/lib/db";
import { PageHeader, SectionHeader } from "@/components/ui/PageHeader";
import { StatTile } from "@/components/ui/StatTile";
import { Icon } from "@/components/ui/Icon";

const COST_LABELS: Record<keyof typeof COSTS, string> = {
  brandProfile: "Brand profile (onboarding)",
  brandKit: "Brand kit",
  calendar: "30-day content calendar",
  playbookNewCategory: "Research a new category",
  playbookCached: "View an already-researched playbook",
  coachMessage: "One Marketing Coach reply",
};

export default async function CreditsPage() {
  const user = await requireUser();
  const plan = PLANS[user.plan];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Your brand"
        title="Credits & Plan"
        description="You only spend credits on AI work. Guides, checklists and saved playbooks are free."
      />

      <p className="flex items-start gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
        <Icon name="shield" size={14} className="mt-0.5 shrink-0 text-accent" />
        <span>
          <b className="font-semibold text-ink-2">Test mode:</b> buttons below simulate payments. No money moves. Razorpay gets
          connected here before launch.
        </span>
      </p>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatTile icon="coin" tone="warn" label="Credits left" value={user.credits} />
        <StatTile icon="star" label="Current plan" value={plan.name} sub={`${plan.monthlyCredits} credits / month`} />
        <StatTile icon="calendar" label="Credits reset on" value={user.renewsOn} sub="Unused credits don't roll over" />
      </section>

      <section>
        <SectionHeader title="Plans" />
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const current = id === user.plan;
            return (
              <div key={id} className={`card flex flex-col p-5 sm:p-6 ${current ? "ring-2 ring-brand" : ""}`}>
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-foreground">{p.name}</p>
                  {current && <span className="badge badge-brand">Your plan</span>}
                </div>
                <p className="mt-3 flex items-baseline gap-1">
                  <span className="tabular font-display text-3xl font-semibold tracking-[-0.03em] text-foreground">
                    ₹{p.priceInr.toLocaleString("en-IN")}
                  </span>
                  <span className="text-sm text-muted">/ month</span>
                </p>
                <p className="mt-1 text-sm text-muted">{p.monthlyCredits} credits every month</p>
                <ul className="mt-5 flex-1 space-y-2 text-sm text-ink-2">
                  {p.perks.map((x) => (
                    <li key={x} className="flex gap-2">
                      <Icon name="check" size={15} strokeWidth={2.25} className="mt-0.5 shrink-0 text-ok" />
                      {x}
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  {current ? (
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-ok"><Icon name="checkCircle" size={16} /> Your plan</p>
                  ) : (
                    <ActionButton action={testChangePlan.bind(null, id)} variant="ghost" pendingText="Processing…">
                      {id === "free" ? "Switch to Free" : `Test-buy ${p.name}`}
                    </ActionButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">Need more this month?</h2>
          <p className="mt-1 text-sm text-muted">
            Top-up pack: {TOP_UP.credits} credits for ₹{TOP_UP.priceInr}. Top-ups are added on top of your plan.
          </p>
          <ActionButton action={testTopUp} className="mt-3" pendingText="Processing…">
            Test-buy top-up
          </ActionButton>
        </div>
        <div className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">What things cost</h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {(Object.keys(COSTS) as (keyof typeof COSTS)[]).map((k) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <td className="py-2.5 text-ink-2">{COST_LABELS[k]}</td>
                  <td className="tabular py-2.5 text-right font-semibold text-foreground">{COSTS[k] === 0 ? "Free" : `${COSTS[k]} credits`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">History</h2>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {user.ledger.slice(0, 30).map((e, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td className="tabular py-2.5 pr-3 text-xs text-subtle">
                  {new Date(e.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="py-2.5 text-ink-2">{e.note}</td>
                <td className={`tabular py-2.5 text-right font-semibold ${e.credits < 0 ? "text-danger" : "text-ok"}`}>
                  {e.credits > 0 ? "+" : ""}
                  {e.credits}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
