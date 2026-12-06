import Link from "next/link";
import type { ApprovalTask, Campaign } from "@/lib/types/core";
import type { ChooseCampaignPayload } from "@/lib/intel/campaigns";

const STATUS: Record<Campaign["status"], string> = {
  active: "badge-ok",
  proposed: "badge-warn",
  completed: "",
  cancelled: "badge-outline line-through",
};

const TASK_STATUS: Partial<Record<ApprovalTask["status"], string>> = {
  pending: "Waiting for you",
  chosen: "You picked one",
  approved: "You picked one",
  rejected: "Skipped",
  expired: "Expired",
};

export function CampaignHistory({ campaigns, ideaTasks }: { campaigns: Campaign[]; ideaTasks: ApprovalTask[] }) {
  const pending = ideaTasks.find((t) => t.status === "pending");
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">Campaigns</h2>

      {pending && (
        <Link href="/approvals" className="mt-3 block rounded-xl border border-accent/25 bg-accent-soft p-4 transition-colors hover:border-accent/50">
          <p className="text-sm font-semibold text-foreground">{pending.title}</p>
          <p className="mt-1 text-sm text-ink-2">{(pending.options ?? []).map((o) => o.label).join(" · ")}</p>
          <p className="mt-2 text-xs font-semibold text-accent">Tap to choose on the Approvals page →</p>
        </Link>
      )}

      {campaigns.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No campaigns yet. Once you pick an idea it shows up here.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {campaigns.map((c) => (
            <li key={c.id} className="rounded-xl border border-line p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">{c.name}</p>
                <span className={`badge capitalize ${STATUS[c.status]}`}>{c.status}</span>
              </div>
              <p className="text-xs text-muted">
                {c.startDate} → {c.endDate}
                {c.occasion && ` · ${c.occasion}`}
              </p>
              {c.offer && <p className="mt-1 text-sm">{c.offer}</p>}
              <p className="mt-1 text-xs text-muted">{c.angle}</p>
            </li>
          ))}
        </ul>
      )}

      {ideaTasks.some((t) => t.status !== "pending") && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-muted">Past idea rounds</summary>
          <ul className="mt-2 space-y-2">
            {ideaTasks
              .filter((t) => t.status !== "pending")
              .map((t) => {
                const p = t.payload as unknown as ChooseCampaignPayload;
                const picked = p.options?.find((o) => o.id === t.choiceId);
                return (
                  <li key={t.id} className="rounded-lg border border-line p-3 text-sm">
                    <p className="text-xs text-muted">
                      {new Date(t.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ·{" "}
                      {TASK_STATUS[t.status] ?? t.status}
                    </p>
                    <p className="mt-1">
                      {(p.options ?? []).map((o, idx) => (
                        <span key={o.id} className={o.id === picked?.id ? "font-semibold text-ok" : "text-muted"}>
                          {idx > 0 && " · "}
                          {o.name}
                          {o.id === picked?.id ? " ✓" : ""}
                        </span>
                      ))}
                    </p>
                    {t.ownerNote && <p className="mt-1 text-xs">Your note: &ldquo;{t.ownerNote}&rdquo;</p>}
                  </li>
                );
              })}
          </ul>
        </details>
      )}
    </section>
  );
}
