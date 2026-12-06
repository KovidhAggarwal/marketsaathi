"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ApprovalTask } from "@/lib/types/core";
import { answerTask } from "@/app/(app)/approvals/actions";
import { formatDay, formatTime, TASK_LABEL } from "./format";

/** One pending approval: pick an option, or approve / reject, with an optional "change something" note. */
export function TaskCard({ task }: { task: ApprovalTask }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const label = TASK_LABEL[task.type] ?? { icon: "✋", label: "Request" };

  const answer = (decision: "approved" | "rejected" | "chosen", choiceId?: string) =>
    start(async () => {
      setMsg(null);
      const res = await answerTask({ taskId: task.id, decision, choiceId, ownerNote: note.trim() || undefined });
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      router.refresh();
    });

  return (
    <article className="card p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-brand">
        {label.icon} {label.label} · <span className="font-normal text-muted">{formatDay(task.createdAt)}, {formatTime(task.createdAt)}</span>
      </p>
      <h3 className="mt-1 text-lg font-semibold">{task.title}</h3>
      {task.description && <p className="mt-1 whitespace-pre-line text-sm text-muted">{task.description}</p>}

      {task.type === "upload_media" ? (
        <div className="mt-4">
          <Link href="/content" className="btn btn-primary">📸 Upload photos & clips</Link>
          <p className="mt-2 text-xs text-muted">The shot list is on the Content Studio page. This clears once you upload.</p>
        </div>
      ) : task.options?.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {task.options.map((o) => (
            <div key={o.id} className="flex flex-col rounded-xl border border-line p-3">
              {o.previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.previewUrl} alt="" className="mb-2 aspect-square w-full rounded-lg object-cover" />
              )}
              <p className="font-semibold">{o.label}</p>
              {o.detail && <p className="mt-1 flex-1 text-sm text-muted">{o.detail}</p>}
              <button className="btn btn-primary mt-3 justify-center" disabled={pending} onClick={() => answer("chosen", o.id)}>
                Choose this
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={pending} onClick={() => answer("approved")}>
            ✓ Approve
          </button>
          <button className="btn btn-ghost" disabled={pending} onClick={() => answer("rejected")}>
            ✕ Say no
          </button>
        </div>
      )}

      {task.type !== "upload_media" && (
        <div className="mt-3">
          {showNote ? (
            <div className="space-y-2">
              <textarea
                className="input min-h-20 text-sm"
                placeholder="e.g. Use the red box photo, and say 'free delivery in Ludhiana'"
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {!task.options?.length && (
                  <button className="btn btn-ghost" disabled={pending || !note.trim()} onClick={() => answer("rejected")}>
                    Send back with my changes
                  </button>
                )}
                <button className="text-xs text-muted underline" onClick={() => setShowNote(false)}>
                  Cancel
                </button>
              </div>
              {task.options?.length ? (
                <p className="text-xs text-muted">Your note goes along with the option you choose.</p>
              ) : null}
            </div>
          ) : (
            <button className="text-sm text-brand underline" onClick={() => setShowNote(true)}>
              ✏️ Change something
            </button>
          )}
        </div>
      )}

      {pending && <p className="mt-2 text-sm text-muted">Saving…</p>}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-red-700"}`}>{msg.text}</p>}
    </article>
  );
}
