"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { CoachMessage } from "@/lib/school/store";
import { resetCoachChat, sendCoachMessage } from "../actions";

export function CoachChat({
  initial,
  starters,
  lessonId,
  lessonTitle,
  titles,
  mode,
  credits,
  cost,
}: {
  initial: CoachMessage[];
  starters: string[];
  lessonId?: string;
  lessonTitle?: string;
  titles: Record<string, string>;
  mode: "mock" | "live";
  credits: number;
  cost: number;
}) {
  const [chat, setChat] = useState<CoachMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const firstScroll = useRef(true);
  const router = useRouter();

  useEffect(() => {
    // Scroll inside the chat panel only, never the whole page.
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: firstScroll.current ? "auto" : "smooth" });
    firstScroll.current = false;
  }, [chat.length, pendingText]);

  function send(text: string) {
    const t = text.trim();
    if (!t || pending) return;
    setError(null);
    setPendingText(t);
    setDraft("");
    start(async () => {
      const res = await sendCoachMessage(t, lessonId);
      setPendingText(null);
      if (res.ok) {
        setChat(res.chat);
        router.refresh(); // refreshes the credit count
      } else {
        setError(res.error);
        setDraft(t);
      }
    });
  }

  return (
    <div className="card flex h-[calc(100dvh-13rem)] min-h-[440px] flex-col overflow-hidden md:h-[calc(100dvh-16rem)]">
      {lessonTitle && (
        <div className="border-b border-line bg-brand-soft px-4 py-2 text-xs text-brand">
          📖 Talking about: <b>{lessonTitle}</b>
        </div>
      )}

      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {chat.length === 0 && !pendingText && (
          <div className="py-6 text-center">
            <p className="text-4xl">🧑‍🏫</p>
            <p className="mt-2 font-semibold">Namaste! What idea are you thinking about?</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              A price, an offer, a festival plan, a new product, an Instagram idea… I&apos;ll test it with B-school frameworks and
              we&apos;ll end with steps for this week.
            </p>
          </div>
        )}

        {chat.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-sm text-white">{m.text}</p>
            </div>
          ) : (
            <div key={m.id} className="flex gap-2">
              <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/20">🧑‍🏫</span>
              <div className="max-w-[90%] space-y-3 rounded-2xl rounded-tl-md border border-line bg-background px-4 py-3 text-sm">
                <div className="space-y-2 whitespace-pre-wrap leading-relaxed">{m.text}</div>
                {m.nextSteps && m.nextSteps.length > 0 && (
                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand">Next steps this week</p>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-5">
                      {m.nextSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {m.lessonIds && m.lessonIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.lessonIds.map((id) => (
                      <Link
                        key={id}
                        href={`/school/${id}`}
                        className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand hover:underline"
                      >
                        📖 {titles[id] ?? "Open lesson"}
                      </Link>
                    ))}
                  </div>
                )}
                {m.by === "mock" && <p className="text-[11px] text-muted">🧪 Sample coach (mock mode)</p>}
              </div>
            </div>
          ),
        )}

        {pendingText && (
          <>
            <div className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand/80 px-4 py-2.5 text-sm text-white">
                {pendingText}
              </p>
            </div>
            <div className="flex gap-2">
              <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/20">🧑‍🏫</span>
              <p className="rounded-2xl rounded-tl-md border border-line bg-background px-4 py-3 text-sm text-muted">Thinking…</p>
            </div>
          </>
        )}
      </div>

      <div className="border-t border-line p-3">
        {chat.length === 0 && (
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {starters.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => (s.endsWith("…") ? setDraft(s.replace("…", "")) : send(s))}
                className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-xs hover:border-brand hover:bg-brand-soft"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <textarea
            className="input min-h-[48px] flex-1 resize-none"
            rows={2}
            maxLength={1200}
            placeholder="Type your idea… (Enter to send, Shift+Enter for a new line)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            aria-label="Message the Marketing Coach"
          />
          <button className="btn btn-primary" disabled={pending || !draft.trim()}>
            {pending ? "…" : "Send"}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            🪙 {cost} credit per reply · you have {credits}
            {mode === "mock" && " · mock mode: sample replies, no AI cost"}
          </span>
          {chat.length > 0 && (
            <button
              type="button"
              className="underline hover:text-brand"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await resetCoachChat();
                  setChat([]);
                  router.refresh();
                })
              }
            >
              Start a new chat
            </button>
          )}
        </div>
        {error && (
          <p className="mt-2 text-sm text-red-700">
            {error}{" "}
            {error.includes("credits") && (
              <Link href="/credits" className="underline">
                Get credits →
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
