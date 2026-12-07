"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setCoachAnswer, setWantsAds } from "@/app/(app)/connections/actions";
import { t, type CoachStep, type Lang, type StepStatus } from "@/lib/meta/coach";
import { PhoneMock } from "./PhoneMock";
import { Icon, type IconName } from "@/components/ui/Icon";

const BADGE: Record<StepStatus, { icon: IconName; en: string; hi: string; cls: string }> = {
  verified: { icon: "check", en: "Checked with Meta", hi: "Meta se check ho gaya", cls: "badge-ok" },
  needs_fix: { icon: "alert", en: "Needs a small fix", hi: "Chhota sa fix chahiye", cls: "badge-danger" },
  said_done: { icon: "clock", en: "Done (we'll check after you connect)", hi: "Ho gaya (connect ke baad check karenge)", cls: "badge-warn" },
  skipped: { icon: "forward", en: "Skipped", hi: "Chhod diya", cls: "" },
  todo: { icon: "clock", en: "To do", hi: "Karna hai", cls: "badge-outline" },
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
    <div className={`card p-4 sm:px-5 ${status === "needs_fix" ? "ring-1 ring-danger/30" : ""}`}>
      <button className="flex w-full items-start gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span
          className={`tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${status === "verified" || status === "said_done" ? "bg-ok-soft text-ok" : "bg-surface-2 text-ink-2"}`}
          aria-hidden
        >
          {status === "verified" || status === "said_done" ? <Icon name="check" size={15} strokeWidth={2.25} /> : index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-foreground">{t(step.title, lang)}</span>
          <span className={`badge mt-1 ${b.cls}`}>
            <Icon name={b.icon} size={12} /> {hi ? b.hi : b.en}
            {status === "todo" && ` · ~${step.minutes} min`}
          </span>
        </span>
        <Icon name="chevronDown" size={18} className={`mt-1.5 shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          {status === "needs_fix" && fix && (
            <p className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
              <Icon name="alert" size={15} className="mt-0.5 shrink-0" /> {fix}
            </p>
          )}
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
                  <button className="btn btn-plain btn-sm" disabled={pending} onClick={() => answer(null)}>
                    {hi ? "Jawab badlein" : "Change answer"}
                  </button>
                )}
              </div>
            </div>
          )}

          {guide && s && (
            <div className="rounded-xl bg-surface-2 p-3 sm:p-4">
              <p className="eyebrow tabular mb-2">
                {hi ? "Screen" : "Screen"} {screen + 1} / {step.screens.length}
              </p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <PhoneMock app={s.app} title={t(s.title, lang)} tap={s.tap && t(s.tap, lang)} />
                <div className="flex-1 space-y-2">
                  <p className="font-semibold">{t(s.title, lang)}</p>
                  <p className="text-sm text-ink-2">{t(s.body, lang)}</p>
                  {s.link && (
                    <a className="btn btn-ghost" href={s.link.href} target="_blank" rel="noopener noreferrer">
                      {t(s.link.label, lang)} <Icon name="arrowUpRight" size={15} />
                    </a>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn btn-ghost" onClick={() => (screen === 0 ? setGuide(false) : setScreen(screen - 1))}>
                  <Icon name="arrowLeft" size={15} /> {hi ? "Peeche" : "Back"}
                </button>
                {last ? (
                  <button className="btn btn-primary" disabled={pending} onClick={() => answer("done")}>
                    {pending ? "…" : <><Icon name="check" size={15} /> {hi ? "Maine kar liya" : "I did it"}</>}
                  </button>
                ) : (
                  <button className="btn btn-primary" onClick={() => setScreen(screen + 1)}>
                    {hi ? "Aage" : "Next"} <Icon name="arrowRight" size={15} />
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
