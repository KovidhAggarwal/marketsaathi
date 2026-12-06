"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setCoachAnswer, setWantsAds } from "@/app/(app)/connections/actions";
import { t, type CoachStep, type Lang, type StepStatus } from "@/lib/meta/coach";
import { PhoneMock } from "./PhoneMock";

const BADGE: Record<StepStatus, { icon: string; en: string; hi: string; cls: string }> = {
  verified: { icon: "✅", en: "Checked with Meta", hi: "Meta se check ho gaya", cls: "text-ok" },
  needs_fix: { icon: "⚠️", en: "Needs a small fix", hi: "Chhota sa fix chahiye", cls: "text-red-700" },
  said_done: { icon: "🟡", en: "Done (we'll check after you connect)", hi: "Ho gaya (connect ke baad check karenge)", cls: "text-amber-700" },
  skipped: { icon: "⏭️", en: "Skipped", hi: "Chhod diya", cls: "text-muted" },
  todo: { icon: "⭕", en: "To do", hi: "Karna hai", cls: "text-muted" },
};

export function CoachStepCard({
  step,
  index,
  status,
  fix,
  lang,
  open: openInitially,
}: {
  step: CoachStep;
  index: number;
  status: StepStatus;
  fix?: string;
  lang: Lang;
  open?: boolean;
}) {
  const [open, setOpen] = useState(!!openInitially);
  const [guide, setGuide] = useState(false);
  const [screen, setScreen] = useState(0);
  const [pending, start] = useTransition();
  const router = useRouter();
  const b = BADGE[status];
  const hi = lang === "hi";

  const answer = (a: "have" | "done" | "skip" | null) =>
    start(async () => {
      if (step.id === "ads_payment") await setWantsAds(a !== "skip");
      if (!(step.id === "ads_payment" && a === "skip")) await setCoachAnswer(step.id, a);
      setGuide(false);
      router.refresh();
    });

  const s = step.screens[screen];
  const last = screen === step.screens.length - 1;

  return (
    <div className={`card p-4 ${status === "verified" ? "border-ok/40" : status === "needs_fix" ? "border-red-300" : ""}`}>
      <button className="flex w-full items-start gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="text-2xl" aria-hidden>
          {step.icon}
        </span>
        <span className="flex-1">
          <span className="block font-semibold">
            {index + 1}. {t(step.title, lang)}
          </span>
          <span className={`text-sm ${b.cls}`}>
            {b.icon} {hi ? b.hi : b.en}
            {status === "todo" && ` · ~${step.minutes} min`}
          </span>
        </span>
        <span className="text-muted">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          {status === "needs_fix" && fix && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">👉 {fix}</p>}
          <p className="text-sm text-muted">{t(step.why, lang)}</p>

          {!guide && status !== "verified" && step.kind === "setup" && (
            <div className="space-y-2">
              <p className="font-medium">{t(step.question, lang)}</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" disabled={pending} onClick={() => answer(step.id === "ads_payment" ? "done" : "have")}>
                  {step.id === "ads_payment" ? (hi ? "Haan, payment jod di" : "Yes, payment added") : hi ? "Haan, hai" : "Yes, I have it"}
                </button>
                <button className="btn btn-ghost" disabled={pending} onClick={() => (setGuide(true), setScreen(0))}>
                  {hi ? "Nahi, mujhe dikhaiye kaise" : "No, show me how"}
                </button>
                <button className="btn btn-ghost" disabled={pending} onClick={() => answer("skip")}>
                  {step.id === "ads_payment" ? (hi ? "Abhi ads nahi" : "No ads for now") : hi ? "Baad mein" : "Later"}
                </button>
                {(status === "said_done" || status === "skipped") && (
                  <button className="text-sm text-muted underline" disabled={pending} onClick={() => answer(null)}>
                    {hi ? "Jawab badlein" : "Change answer"}
                  </button>
                )}
              </div>
            </div>
          )}

          {guide && s && (
            <div className="rounded-xl bg-brand-soft p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                {hi ? "Screen" : "Screen"} {screen + 1} / {step.screens.length}
              </p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <PhoneMock app={s.app} title={t(s.title, lang)} tap={s.tap && t(s.tap, lang)} />
                <div className="flex-1 space-y-2">
                  <p className="font-semibold">{t(s.title, lang)}</p>
                  <p className="text-sm">{t(s.body, lang)}</p>
                  {s.link && (
                    <a className="btn btn-ghost" href={s.link.href} target="_blank" rel="noopener noreferrer">
                      {t(s.link.label, lang)} ↗
                    </a>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn btn-ghost" onClick={() => (screen === 0 ? setGuide(false) : setScreen(screen - 1))}>
                  ← {hi ? "Peeche" : "Back"}
                </button>
                {last ? (
                  <button className="btn btn-primary" disabled={pending} onClick={() => answer("done")}>
                    {pending ? "…" : hi ? "Maine kar liya ✓" : "I did it ✓"}
                  </button>
                ) : (
                  <button className="btn btn-primary" onClick={() => setScreen(screen + 1)}>
                    {hi ? "Aage" : "Next"} →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
