import { requireUser } from "@/lib/session";
import { COSTS, PLANS, TOP_UP } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { testChangePlan, testTopUp } from "@/app/actions";
import type { PlanId } from "@/lib/db";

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
      <header>
        <h1 className="font-display text-3xl font-bold">🪙 Credits & Plan</h1>
        <p className="mt-1 text-muted">You only spend credits on AI work. Guides, checklists and saved playbooks are free.</p>
      </header>

      <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs">
        🧪 <b>Test mode:</b> buttons below simulate payments. No money moves. Razorpay gets connected here before launch.
      </p>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-sm text-muted">Credits left</p>
          <p className="text-4xl font-bold text-brand">{user.credits}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-muted">Current plan</p>
          <p className="text-2xl font-bold">{plan.name}</p>
          <p className="text-xs text-muted">{plan.monthlyCredits} credits / month</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-muted">Credits reset on</p>
          <p className="text-2xl font-bold">{user.renewsOn}</p>
          <p className="text-xs text-muted">Unused credits don&apos;t roll over</p>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Plans</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const current = id === user.plan;
            return (
              <div key={id} className={`card flex flex-col p-5 ${current ? "ring-2 ring-brand" : ""}`}>
                <p className="font-semibold">{p.name}</p>
                <p className="mt-1 text-3xl font-bold">
                  ₹{p.priceInr}
                  <span className="text-sm font-normal text-muted">/month</span>
                </p>
                <p className="mt-1 text-sm text-brand">🪙 {p.monthlyCredits} credits every month</p>
                <ul className="mt-3 flex-1 list-disc space-y-1 pl-5 text-sm">
                  {p.perks.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <div className="mt-4">
                  {current ? (
                    <p className="text-sm font-semibold text-ok">✓ Your plan</p>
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
        <div className="card p-5">
          <h2 className="font-semibold">Need more this month?</h2>
          <p className="mt-1 text-sm text-muted">
            Top-up pack: {TOP_UP.credits} credits for ₹{TOP_UP.priceInr}. Top-ups are added on top of your plan.
          </p>
          <ActionButton action={testTopUp} className="mt-3" pendingText="Processing…">
            Test-buy top-up
          </ActionButton>
        </div>
        <div className="card p-5">
          <h2 className="font-semibold">What things cost</h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {(Object.keys(COSTS) as (keyof typeof COSTS)[]).map((k) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <td className="py-1.5">{COST_LABELS[k]}</td>
                  <td className="py-1.5 text-right font-semibold">{COSTS[k] === 0 ? "Free" : `🪙 ${COSTS[k]}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">History</h2>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {user.ledger.slice(0, 30).map((e, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td className="py-2 pr-3 text-xs text-muted">
                  {new Date(e.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="py-2">{e.note}</td>
                <td className={`py-2 text-right font-semibold ${e.credits < 0 ? "text-red-700" : "text-ok"}`}>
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
