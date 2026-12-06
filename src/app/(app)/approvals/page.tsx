import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { TaskCard } from "@/components/core/TaskCard";
import { formatDay, TASK_LABEL } from "@/components/core/format";
import type { ApprovalTask } from "@/lib/types/core";

export const dynamic = "force-dynamic";

const RESOLVED_LABEL: Record<Exclude<ApprovalTask["status"], "pending">, { text: string; cls: string }> = {
  approved: { text: "Approved", cls: "bg-emerald-100 text-emerald-800" },
  chosen: { text: "Chosen", cls: "bg-emerald-100 text-emerald-800" },
  done: { text: "Done", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { text: "Said no", cls: "bg-stone-200 text-stone-700" },
  expired: { text: "Expired", cls: "bg-stone-100 text-stone-500" },
};

export default async function ApprovalsPage() {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  const pending = s.core.tasks.filter((t) => t.status === "pending");
  const history = s.core.tasks.filter((t) => t.status !== "pending").slice(0, 30);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">✋ Approvals</h1>
        <p className="mt-1 text-muted">
          Things the agent wants your OK on. Change how much it asks in{" "}
          <Link href="/settings" className="text-brand underline">Agent Settings</Link>.
        </p>
      </header>

      {pending.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-3xl">🎉</p>
          <p className="mt-2 font-semibold">All caught up</p>
          <p className="mt-1 text-sm text-muted">Nothing needs you right now. The agent will ask here when it does.</p>
        </div>
      ) : (
        <section className="space-y-4">
          <p className="text-sm font-semibold">{pending.length} waiting for you</p>
          {pending.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Already answered</h2>
          <ul className="card divide-y divide-line">
            {history.map((t) => {
              const r =
                t.status === "rejected" && t.ownerNote
                  ? { text: "Changes asked", cls: "bg-amber-100 text-amber-800" }
                  : (RESOLVED_LABEL[t.status as keyof typeof RESOLVED_LABEL] ?? RESOLVED_LABEL.done);
              const choice = t.choiceId ? t.options?.find((o) => o.id === t.choiceId)?.label : undefined;
              return (
                <li key={t.id} className="flex items-start gap-3 p-3 text-sm">
                  <span>{TASK_LABEL[t.type]?.icon ?? "✋"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t.title}</p>
                    {choice && <p className="text-xs text-muted">You picked: {choice}</p>}
                    {t.ownerNote && <p className="text-xs text-muted">Your note: “{t.ownerNote}”</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.cls}`}>{r.text}</span>
                    {t.resolvedAt && <p className="mt-1 text-xs text-muted">{formatDay(t.resolvedAt)}</p>}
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
