import { ActionButton } from "@/components/ActionButton";
import { ReportView, weekLabel } from "@/components/seo/ReportView";
import { SectionTitle } from "@/components/seo/parts";
import { fmt, inr, shortDate } from "@/lib/seo/format";
import { whatsappText } from "@/lib/seo/report";
import { weekBounds } from "@/lib/seo/time";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { requireUser } from "@/lib/session";
import { makeReportNow, sendReportToWhatsApp } from "./actions";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const reports = state.intel.reports;
  const [latest, ...past] = reports;
  const now = agentNow(state);
  const thisWeek = weekBounds(now).weekStart;
  const hasThisWeek = reports.some((r) => r.weekStart === thisWeek);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">📊 Reports</h1>
          <p className="text-muted">Every Sunday the agent sums up your week in simple words.</p>
        </div>
        {!hasThisWeek && (
          <ActionButton action={makeReportNow} variant={latest ? "ghost" : "primary"} pendingText="Making report…">
            Make this week&apos;s report now
          </ActionButton>
        )}
      </div>

      {!latest ? (
        <div className="card p-10 text-center text-muted">
          <p className="text-4xl">📊</p>
          <p className="mt-3">Your first weekly report arrives on Sunday.</p>
          <p className="mt-1 text-sm">It shows how many people saw you, messaged you and ordered, what ads cost, and the plan for next week.</p>
        </div>
      ) : (
        <>
          <ReportView report={latest} />

          <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">📲 WhatsApp summary</p>
              <p className="text-sm text-muted">
                {latest.sentToWhatsAppAt
                  ? `Sent on ${shortDate(latest.sentToWhatsAppAt)} (simulated).`
                  : "Not sent yet."}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-brand">See the message</summary>
                <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-[#e7fbe0] p-3 font-sans text-sm">{whatsappText(latest, user)}</pre>
              </details>
            </div>
            <ActionButton action={sendReportToWhatsApp.bind(null, latest.id)} pendingText="Sending…" variant={latest.sentToWhatsAppAt ? "ghost" : "primary"}>
              {latest.sentToWhatsAppAt ? "Send again (simulated)" : "Send to WhatsApp (simulated)"}
            </ActionButton>
          </section>
        </>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Past reports</SectionTitle>
          <ul className="space-y-2">
            {past.map((r) => (
              <li key={r.id}>
                <details className="card p-4">
                  <summary className="cursor-pointer list-none">
                    <p className="text-xs text-muted">Week of {weekLabel(r)}</p>
                    <p className="font-medium">{r.headline}</p>
                    <p className="mt-1 text-xs text-muted">
                      👀 {fmt(r.metrics.reach)} · 💬 {fmt(r.metrics.messages)} · 🛒 {fmt(r.metrics.orders)} ({inr(r.metrics.revenueInr)}) · 💸{" "}
                      {inr(r.metrics.adSpendInr)}
                    </p>
                  </summary>
                  <div className="mt-4 border-t border-line pt-4">
                    <ReportView report={r} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
