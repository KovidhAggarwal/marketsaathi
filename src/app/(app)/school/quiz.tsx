"use client";

import { useState, useTransition } from "react";
import type { QuizQuestion } from "@/lib/school/curriculum";
import { submitQuiz } from "./actions";
import { Icon } from "@/components/ui/Icon";

export function LessonQuiz({
  lessonId,
  questions,
  best,
}: {
  lessonId: string;
  questions: QuizQuestion[];
  best: { score: number; total: number } | null;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const allAnswered = answers.every((a) => a !== null);

  function check() {
    start(async () => {
      setError(null);
      const res = await submitQuiz(lessonId, answers as number[]);
      if (res.ok) {
        setResult({ score: res.score, total: res.total });
        setChecked(true);
      } else setError(res.error);
    });
  }

  function retry() {
    setAnswers(questions.map(() => null));
    setChecked(false);
    setResult(null);
  }

  return (
    <div className="mt-4 space-y-5">
      {questions.map((q, qi) => (
        <fieldset key={qi}>
          <legend className="font-medium text-foreground">
            {qi + 1}. {q.q}
          </legend>
          <div className="mt-2 grid gap-2">
            {q.options.map((opt, oi) => {
              const picked = answers[qi] === oi;
              const correct = q.answer === oi;
              let cls = "border-line hover:border-line-strong";
              if (checked && correct) cls = "border-ok/50 bg-ok-soft";
              else if (checked && picked) cls = "border-danger/40 bg-danger-soft";
              else if (picked) cls = "border-brand bg-brand-soft/60";
              return (
                <label
                  key={oi}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${cls} ${checked ? "cursor-default" : ""}`}
                >
                  <input
                    type="radio"
                    name={`q-${lessonId}-${qi}`}
                    className="accent-[var(--brand)]"
                    checked={picked}
                    disabled={checked}
                    onChange={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))}
                  />
                  <span className="text-ink-2">{opt}</span>
                  {checked && correct && <Icon name="check" size={16} strokeWidth={2.25} className="ml-auto shrink-0 text-ok" />}
                </label>
              );
            })}
          </div>
          {checked && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-muted">
              <Icon name="bulb" size={14} className="mt-0.5 shrink-0 text-accent" /> {q.why}
            </p>
          )}
        </fieldset>
      ))}

      {result ? (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl p-4 ${result.score === result.total ? "bg-ok-soft" : "bg-surface-2"}`}>
          <p className="flex items-center gap-2 font-semibold text-foreground">
            <Icon name={result.score === result.total ? "star" : "check"} size={17} className={result.score === result.total ? "text-ok" : "text-ink-2"} />
            {result.score === result.total ? "Perfect!" : result.score >= result.total - 1 ? "Nice!" : "Good try!"} You got{" "}
            <span className="tabular">
              {result.score}/{result.total}
            </span>
            .
          </p>
          <button className="btn btn-ghost" onClick={retry}>
            Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" disabled={!allAnswered || pending} onClick={check}>
            {pending ? "Checking…" : "Check my answers"}
          </button>
          {best && (
            <span className="tabular text-sm text-muted">
              Best so far: {best.score}/{best.total}
            </span>
          )}
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
