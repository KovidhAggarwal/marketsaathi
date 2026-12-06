"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ApprovalTask } from "@/lib/types/core";
import { answerTask } from "@/app/(app)/approvals/actions";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatDay, formatTime, TASK_LABEL } from "./format";

/** One pending approval: pick an option, or approve / reject, with an optional "change something" note. */
export function TaskCard({ task }: { task: ApprovalTask }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const label: { label: string; ic?: IconName } = TASK_LABEL[task.type] ?? { label: "Request" };

  const answer = (decision: "approved" | "rejected" | "chosen", choiceId?: string) =>
    start(async () => {
      setMsg(null);
      const res = await answerTask({ taskId: task.id, decision, choiceId, ownerNote: note.trim() || undefined });
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      router.refresh();
    });

  return (
    <article className="card overflow-hidden">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Icon name={label.ic ?? "hand"} size={16} />
          </span>
          <p className="min-w-0 text-[13px] font-semibold text-ink-2">
            {label.label}
            <span className="tabular ml-2 font-normal text-subtle">
              {formatDay(task.createdAt)}, {formatTime(task.createdAt)}
            </span>
          </p>
        </div>
        <h3 className="mt-3 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-foreground">{task.title}</h3>
        {task.description && (
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-muted">{task.description}</p>
        )}

        {task.type === "upload_media" ? (
          <div className="mt-5">
            <Link href="/content" className="btn btn-primary">
              <Icon name="upload" size={16} /> Upload photos &amp; clips
            </Link>
            <p className="mt-2 text-xs text-muted">The shot list is on the Content Studio page. This clears once you upload.</p>
          </div>
        ) : task.options?.length ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {task.options.map((o) => (
              <div
                key={o.id}
                className="group flex flex-col rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-2/40"
              >
                {o.previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.previewUrl} alt="" className="mb-3 aspect-square w-full rounded-lg object-cover" />
                )}
                <p className="font-semibold leading-snug text-foreground">{o.label}</p>
                {o.detail && <p className="mt-1 flex-1 text-sm leading-relaxed text-muted">{o.detail}</p>}
                <button className="btn btn-ghost mt-4 w-full group-hover:border-brand/40 group-hover:text-brand" disabled={pending} onClick={() => answer("chosen", o.id)}>
                  Choose this
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn btn-primary min-w-28 max-sm:flex-1" disabled={pending} onClick={() => answer("approved")}>
              <Icon name="check" size={16} strokeWidth={2.25} /> Approve
            </button>
            <button className="btn btn-ghost min-w-28 max-sm:flex-1" disabled={pending} onClick={() => answer("rejected")}>
              <Icon name="x" size={15} /> Say no
            </button>
          </div>
        )}
      </div>

      {(task.type !== "upload_media" || pending || msg) && (
        <div className="border-t border-line bg-surface-2/50 px-5 py-3 sm:px-6">
          {task.type !== "upload_media" &&
            (showNote ? (
              <div className="space-y-2">
                <textarea
                  className="input min-h-20 text-sm"
                  placeholder="e.g. Use the red box photo, and say 'free delivery in Ludhiana'"
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  {!task.options?.length && (
                    <button className="btn btn-ghost btn-sm" disabled={pending || !note.trim()} onClick={() => answer("rejected")}>
                      Send back with my changes
                    </button>
                  )}
                  <button className="btn btn-plain btn-sm" onClick={() => setShowNote(false)}>
                    Cancel
                  </button>
                </div>
                {task.options?.length ? (
                  <p className="text-xs text-muted">Your note goes along with the option you choose.</p>
                ) : null}
              </div>
            ) : (
              <button className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground" onClick={() => setShowNote(true)}>
                <Icon name="edit" size={14} /> Change something
              </button>
            ))}

          {pending && <p className="mt-2 text-sm text-muted">Saving…</p>}
          {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
        </div>
      )}
    </article>
  );
}
