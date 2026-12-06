import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { TaskCard } from "@/components/core/TaskCard";
import { formatDay, TASK_LABEL } from "@/components/core/format";
import type { ApprovalTask } from "@/lib/types/core";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader, SectionHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";

const RESOLVED_LABEL: Record<Exclude<ApprovalTask["status"], "pending">, { text: string; cls: string }> = {
  approved: { text: "Approved", cls: "badge-ok" },
  chosen: { text: "Chosen", cls: "badge-ok" },
  done: { text: "Done", cls: "badge-ok" },
  rejected: { text: "Said no", cls: "" },
  expired: { text: "Expired", cls: "badge-outline" },
};

export default async function ApprovalsPage() {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  const pending = s.core.tasks.filter((t) => t.status === "pending");
  const history = s.core.tasks.filter((t) => t.status !== "pending").slice(0, 30);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Autopilot"
        title="Approvals"
        description={
          <>
            Things the agent wants your OK on. Change how much it asks in{" "}
            <Link href="/settings" className="link">Agent Settings</Link>.
          </>
        }
      />

      {pending.length === 0 ? (
        <EmptyState icon="checkCircle" tone="ok" title="All caught up">
          Nothing needs you right now. The agent will ask here when it does.
        </EmptyState>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="badge badge-warn tabular">{pending.length}</span>
            <p className="text-sm font-semibold text-foreground">waiting for you</p>
          </div>
          {pending.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </section>
      )}

      {history.length > 0 && (
        <section>
          <SectionHeader title="Already answered" />
          <ul className="card divide-y divide-line overflow-hidden">
            {history.map((t) => {
              const r =
                t.status === "rejected" && t.ownerNote
                  ? { text: "Changes asked", cls: "badge-warn" }
                  : (RESOLVED_LABEL[t.status as keyof typeof RESOLVED_LABEL] ?? RESOLVED_LABEL.done);
              const choice = t.choiceId ? t.options?.find((o) => o.id === t.choiceId)?.label : undefined;
              return (
                <li key={t.id} className="flex items-start gap-3 px-4 py-3.5 text-sm sm:px-5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    <Icon name={TASK_LABEL[t.type]?.ic ?? "hand"} size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug text-foreground">{t.title}</p>
                    {choice && <p className="mt-0.5 text-xs text-muted">You picked: {choice}</p>}
                    {t.ownerNote && <p className="mt-0.5 text-xs text-muted">Your note: “{t.ownerNote}”</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`badge ${r.cls}`}>{r.text}</span>
                    {t.resolvedAt && <p className="tabular mt-1 text-xs text-subtle">{formatDay(t.resolvedAt)}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
