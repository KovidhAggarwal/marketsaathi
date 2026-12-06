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
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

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
      <PageHeader
        eyebrow="Autopilot"
        title="Reports"
        description="Every Sunday the agent sums up your week in simple words."
        actions={
          !hasThisWeek && (
            <ActionButton action={makeReportNow} variant={latest ? "ghost" : "primary"} pendingText="Making report…">
              Make this week&apos;s report now
            </ActionButton>
          )
        }
      />

      {!latest ? (
        <EmptyState icon="chart" tone="brand" title="Your first weekly report arrives on Sunday">
          It shows how many people saw you, messaged you and ordered, what ads cost, and the plan for next week.
        </EmptyState>
      ) : (
        <>
          <ReportView report={latest} />

          <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
            <div className="flex min-w-0 flex-1 gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok">
                <Icon name="whatsapp" size={18} />
              </span>
              <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">WhatsApp summary</p>
              <p className="text-sm text-muted">
                {latest.sentToWhatsAppAt
                  ? `Sent on ${shortDate(latest.sentToWhatsAppAt)} (simulated).`
                  : "Not sent yet."}
              </p>
              <details className="mt-2">
                <summary className="link cursor-pointer text-sm">See the message</summary>
                <pre className="mt-3 max-w-md whitespace-pre-wrap rounded-2xl rounded-tl-md bg-[#e9f7e4] p-3.5 font-sans text-sm leading-relaxed text-ink-2 shadow-xs">{whatsappText(latest, user)}</pre>
              </details>
              </div>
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
                <details className="card group p-4 sm:p-5">
                  <summary className="flex cursor-pointer list-none items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="eyebrow">Week of {weekLabel(r)}</p>
                      <p className="mt-1 font-medium text-foreground">{r.headline}</p>
                      <p className="tabular mt-1.5 text-xs text-muted">
                        {fmt(r.metrics.reach)} reached · {fmt(r.metrics.messages)} messages · {fmt(r.metrics.orders)} orders (
                        {inr(r.metrics.revenueInr)}) · {inr(r.metrics.adSpendInr)} ads
                      </p>
                    </div>
                    <Icon name="chevronDown" size={18} className="mt-1 shrink-0 text-subtle transition-transform group-open:rotate-180" />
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
