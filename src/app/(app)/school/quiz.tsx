"use client";

import { useState, useTransition } from "react";
import type { QuizQuestion } from "@/lib/school/curriculum";
import { submitQuiz } from "./actions";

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
          <legend className="font-medium">
            {qi + 1}. {q.q}
          </legend>
          <div className="mt-2 grid gap-2">
            {q.options.map((opt, oi) => {
              const picked = answers[qi] === oi;
              const correct = q.answer === oi;
              let cls = "border-line hover:border-brand";
              if (checked && correct) cls = "border-ok bg-ok/10";
              else if (checked && picked) cls = "border-red-400 bg-red-50";
              else if (picked) cls = "border-brand bg-brand-soft";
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
                  <span>{opt}</span>
                  {checked && correct && <span className="ml-auto text-ok">✓</span>}
                </label>
              );
            })}
          </div>
          {checked && <p className="mt-2 text-sm text-muted">💡 {q.why}</p>}
        </fieldset>
      ))}

      {result ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft p-4">
          <p className="font-semibold">
            {result.score === result.total ? "🏆 Perfect!" : result.score >= result.total - 1 ? "👏 Nice!" : "👍 Good try!"} You got{" "}
            {result.score}/{result.total}.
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
            <span className="text-sm text-muted">
              Best so far: {best.score}/{best.total}
            </span>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
