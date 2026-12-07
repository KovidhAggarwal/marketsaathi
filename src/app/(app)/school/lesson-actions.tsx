"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { handExerciseToAgent, markRead, toggleExerciseDone } from "./actions";
import { Icon } from "@/components/ui/Icon";

export function ExerciseActions({ lessonId, done, handed }: { lessonId: string; done: boolean; handed: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  return (
    <div className="mt-5 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setMsg(null);
              const res = await handExerciseToAgent(lessonId);
              setMsg(res.ok ? { ok: true, text: res.message ?? "Sent to your agent." } : { ok: false, text: res.error });
              if (res.ok) router.refresh();
            })
          }
        >
          {!pending && <Icon name="bolt" size={16} />}
          {pending ? "Sending…" : handed ? "Hand to my agent again" : "Hand to my agent"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setMsg(null);
              const res = await toggleExerciseDone(lessonId, !done);
              if (!res.ok) setMsg({ ok: false, text: res.error });
              router.refresh();
            })
          }
        >
          <Icon name="check" size={16} className={done ? "text-ok" : ""} />
          {done ? "Done this week (undo)" : "I did it myself"}
        </button>
      </div>
      <p className="text-xs text-muted">
        Your agent turns this task into 3 campaign ideas for you to pick from. Nothing is posted without your OK.
      </p>
      {msg &&
        (msg.ok ? (
          <p className="flex flex-wrap items-center gap-1 text-sm text-ok">
            <Icon name="check" size={15} /> {msg.text.replace(" Pick a campaign on the Approvals page.", "")}{" "}
            <Link href="/approvals" className="link inline-flex items-center gap-0.5">
              Open Approvals <Icon name="arrowRight" size={13} />
            </Link>
          </p>
        ) : (
          <p className="text-sm text-danger">{msg.text}</p>
        ))}
    </div>
  );
}

export function MarkReadButton({ lessonId }: { lessonId: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="text-center">
      <button
        type="button"
        className="btn btn-ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await markRead(lessonId);
            router.refresh();
          })
        }
      >
        {!pending && <Icon name="book" size={16} />}
        {pending ? "Saving…" : "Mark lesson as read"}
      </button>
    </div>
  );
}
