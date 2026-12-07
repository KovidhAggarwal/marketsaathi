"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setCoachAnswer, setWantsAds } from "@/app/(app)/connections/actions";
import { t, type CoachStep, type Lang, type StepStatus } from "@/lib/meta/coach";
import { PhoneMock } from "./PhoneMock";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Wordmark";

export type ChatStep = { step: CoachStep; status: StepStatus; fix?: string };

function Agent({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface shadow-card ring-1 ring-line" aria-hidden>
        <LogoMark size={18} />
      </span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-surface px-4 py-2.5 text-ink-2 shadow-card ring-1 ring-line">{children}</div>
    </div>
  );
}

function Owner({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2 text-white">{children}</div>
    </div>
  );
}

const ANSWER_TEXT: Record<StepStatus, { en: string; hi: string }> = {
  verified: { en: "Done (Meta confirmed)", hi: "Ho gaya (Meta ne confirm kiya)" },
  said_done: { en: "Yes, done", hi: "Haan, ho gaya" },
  skipped: { en: "Later", hi: "Baad mein" },
  needs_fix: { en: "I tried", hi: "Koshish ki" },
  todo: { en: "", hi: "" },
};

/** One question at a time: past answers as chat bubbles, then the current question with big answer buttons. */
export function ChatCoach({
  steps,
  lang,
  connectMetaHref,
  connectWhatsAppHref,
}: {
  steps: ChatStep[];
  lang: Lang;
  connectMetaHref: string;
  connectWhatsAppHref: string | null;
}) {
  const [screen, setScreen] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const hi = lang === "hi";
  const L = (en: string, h: string) => (hi ? h : en);
  const current = steps.find((s) => s.status === "todo" || s.status === "needs_fix");
  const past = current ? steps.slice(0, steps.indexOf(current)) : steps;

  const answer = (step: CoachStep, a: "have" | "done" | "skip") =>
    start(async () => {
      if (step.id === "ads_payment") await setWantsAds(a !== "skip");
      if (!(step.id === "ads_payment" && a === "skip")) await setCoachAnswer(step.id, a);
      setScreen(null);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <Agent>
        {L(
          "Namaste! I'll help you set up Facebook, Instagram and WhatsApp so I can post and reply for you. One question at a time. I will never ask for your password.",
          "Namaste! Main aapka Facebook, Instagram aur WhatsApp set karne mein madad karunga, taaki main aapke liye post aur reply kar sakoon. Ek-ek sawaal. Main kabhi password nahi maangunga.",
        )}
      </Agent>

      {past.map(({ step, status }) => (
        <div key={step.id} className="space-y-2">
          <Agent>{t(step.question, lang)}</Agent>
          <Owner>{ANSWER_TEXT[status][lang]}</Owner>
        </div>
      ))}

      {current ? (
        <div className="space-y-2">
          {current.status === "needs_fix" && current.fix && (
            <Agent>
              <Icon name="alert" size={15} className="mr-1 inline align-[-2px] text-danger" />
              {L("I checked with Meta and something is missing:", "Maine Meta se check kiya, kuch reh gaya hai:")} {current.fix}
            </Agent>
          )}
          <Agent>
            <p className="font-medium text-foreground">
              {t(current.step.question, lang)}
            </p>
            <p className="mt-1 text-sm text-muted">{t(current.step.why, lang)}</p>
          </Agent>

          {screen !== null && current.step.screens[screen] && (
            <Agent>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <PhoneMock
                  app={current.step.screens[screen].app}
                  title={t(current.step.screens[screen].title, lang)}
                  tap={current.step.screens[screen].tap && t(current.step.screens[screen].tap!, lang)}
                />
                <div className="space-y-2">
                  <p className="text-xs text-muted">
                    {screen + 1} / {current.step.screens.length}
                  </p>
                  <p className="font-semibold">{t(current.step.screens[screen].title, lang)}</p>
                  <p className="text-sm">{t(current.step.screens[screen].body, lang)}</p>
                  {current.step.screens[screen].link && (
                    <a className="btn btn-ghost" href={current.step.screens[screen].link!.href} target="_blank" rel="noopener noreferrer">
                      {t(current.step.screens[screen].link!.label, lang)} <Icon name="arrowUpRight" size={15} />
                    </a>
                  )}
                </div>
              </div>
            </Agent>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {current.step.kind === "connect" ? (
              current.step.id === "connect_meta" ? (
                <a className="btn btn-primary" href={connectMetaHref}>
                  {L("Connect with Facebook", "Facebook se jodiye")}
                </a>
              ) : connectWhatsAppHref ? (
                <a className="btn btn-primary" href={connectWhatsAppHref}>
                  {L("Connect WhatsApp", "WhatsApp jodiye")}
                </a>
              ) : (
                <a className="btn btn-primary" href="/connections">
                  {L("Connect WhatsApp", "WhatsApp jodiye")}
                </a>
              )
            ) : screen === null ? (
              <>
                <button className="btn btn-primary" disabled={pending} onClick={() => answer(current.step, current.step.id === "ads_payment" ? "done" : "have")}>
                  {current.step.id === "ads_payment" ? L("Yes, payment added", "Haan, payment jod di") : L("Yes, I have it", "Haan, hai")}
                </button>
                <button className="btn btn-ghost" disabled={pending} onClick={() => setScreen(0)}>
                  {L("No, show me how", "Nahi, dikhaiye kaise")}
                </button>
                <button className="btn btn-ghost" disabled={pending} onClick={() => answer(current.step, "skip")}>
                  {current.step.id === "ads_payment" ? L("No ads for now", "Abhi ads nahi") : L("Later", "Baad mein")}
                </button>
              </>
            ) : screen < current.step.screens.length - 1 ? (
              <>
                <button className="btn btn-ghost" onClick={() => setScreen(screen === 0 ? null : screen - 1)}>
                  <Icon name="arrowLeft" size={15} /> {L("Back", "Peeche")}
                </button>
                <button className="btn btn-primary" onClick={() => setScreen(screen + 1)}>
                  {L("Next", "Aage")} <Icon name="arrowRight" size={15} />
                </button>
              </>
            ) : (
              <>
                <button className="btn btn-ghost" onClick={() => setScreen(screen - 1)}>
                  <Icon name="arrowLeft" size={15} /> {L("Back", "Peeche")}
                </button>
                <button className="btn btn-primary" disabled={pending} onClick={() => answer(current.step, "done")}>
                  {pending ? "…" : <><Icon name="check" size={15} /> {L("I did it", "Maine kar liya")}</>}
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <Agent>
          <Icon name="sparkle" size={15} className="mr-1 inline align-[-2px] text-brand" />
          {L(
            "All set! I can now post, reply and run ads for you, following your rules in Agent Settings. Every action shows in your Live Feed.",
            "Sab ho gaya! Ab main aapke liye post, reply aur ads kar sakta hoon, Agent Settings ke niyamon ke hisaab se. Har kaam Live Feed mein dikhega.",
          )}
        </Agent>
      )}
    </div>
  );
}
