import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getLesson, getModule, neighbours, MODULES, type FactStatus, type Source } from "@/lib/school/curriculum";
import { getSchool } from "@/lib/school/store";
import { LessonQuiz } from "../quiz";
import { ExerciseActions, MarkReadButton } from "../lesson-actions";

const STATUS: Record<FactStatus, { label: string; cls: string }> = {
  verified: { label: "✔ Facts checked in sources", cls: "bg-ok/10 text-ok" },
  approx: { label: "≈ Widely reported; details may vary", cls: "bg-accent/15 text-[#7a5a00]" },
  unverified: { label: "⚠ Not confirmed", cls: "bg-red-50 text-red-700" },
  opinion: { label: "💭 Our reading of the story", cls: "bg-brand-soft text-brand" },
};

function SourceLink({ s }: { s: Source }) {
  return (
    <a
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-2 rounded-lg border border-line p-3 text-sm hover:border-brand hover:bg-brand-soft/50"
    >
      <span className="mt-0.5 text-base">{s.kind === "free course" ? "🎓" : s.kind === "reference" ? "📖" : s.kind === "research" ? "🔬" : "📰"}</span>
      <span className="min-w-0">
        <span className="block font-medium group-hover:text-brand">{s.title} ↗</span>
        <span className="block text-xs text-muted">{s.publisher}</span>
      </span>
    </a>
  );
}

export default async function LessonPage({ params }: { params: Promise<{ lesson: string }> }) {
  const { lesson: id } = await params;
  const lesson = getLesson(id);
  if (!lesson) notFound();
  const user = await requireUser();
  const school = await getSchool(user.id);
  const progress = school.progress[lesson.id] ?? {};
  const mod = getModule(lesson.moduleId)!;
  const modIndex = MODULES.findIndex((m) => m.id === mod.id) + 1;
  const { prev, next } = neighbours(lesson.id);
  const status = STATUS[lesson.example.status];

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <nav className="text-sm text-muted">
        <Link href="/school" className="hover:text-brand">
          🎓 Marketing School
        </Link>{" "}
        › Module {modIndex}: {mod.title}
      </nav>

      <header>
        <p className="text-4xl">{lesson.emoji}</p>
        <h1 className="mt-2 font-display text-3xl font-bold leading-tight">{lesson.title}</h1>
        <p className="mt-2 text-lg text-muted">{lesson.hook}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-brand-soft px-2.5 py-1 font-semibold text-brand">⏱ {lesson.minutes} min</span>
          <span className="rounded-full bg-brand-soft px-2.5 py-1 font-semibold text-brand">🧠 {lesson.framework}</span>
          {progress.quiz && (
            <span className="rounded-full bg-ok/10 px-2.5 py-1 font-semibold text-ok">
              ✅ Quiz {progress.quiz.score}/{progress.quiz.total}
            </span>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">🏫 Where it&apos;s taught: {lesson.taughtIn}</p>
      </header>

      <section className="card p-5">
        <h2 className="font-display text-xl font-bold">The idea</h2>
        <div className="mt-3 space-y-3 leading-relaxed">
          {lesson.idea.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="mt-5 rounded-xl bg-brand-soft p-4">
          <h3 className="text-sm font-semibold text-brand">Remember</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {lesson.keyPoints.map((k) => (
              <li key={k} className="flex gap-2">
                <span className="text-brand">●</span>
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-line bg-accent/10 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Real example</p>
          <h2 className="font-display text-2xl font-bold">{lesson.example.brand}</h2>
          <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${status.cls}`}>{status.label}</span>
        </div>
        <div className="space-y-3 p-5">
          <p className="leading-relaxed">{lesson.example.story}</p>
          <p className="rounded-lg border-l-4 border-accent bg-background p-3 text-sm">
            <b>The lesson for you:</b> {lesson.example.lesson}
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>Sources:</span>
            {lesson.example.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-brand">
                {s.title}
              </a>
            ))}
          </div>
          {lesson.example.playbookBrand && (
            <Link href="/playbook" className="inline-block text-sm font-medium text-brand hover:underline">
              See more brand stories in Brand Playbooks →
            </Link>
          )}
        </div>
      </section>

      <section className="card border-brand/40 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">Do this in your shop this week</p>
        <h2 className="mt-1 font-display text-xl font-bold">🛠️ {lesson.exercise.title}</h2>
        <p className="mt-1 text-xs text-muted">
          ⏱ {lesson.exercise.time} · 💰 {lesson.exercise.cost}
        </p>
        <ol className="mt-4 space-y-2.5">
          {lesson.exercise.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                {i + 1}
              </span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
        <ExerciseActions lessonId={lesson.id} done={!!progress.exerciseDoneAt} handed={!!progress.handedAt} />
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-bold">✏️ Quick check</h2>
        <p className="text-sm text-muted">3 questions. No pressure: you can try again.</p>
        <LessonQuiz lessonId={lesson.id} questions={lesson.quiz} best={progress.quiz ?? null} />
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-bold">📚 Go deeper (free)</h2>
        <p className="text-sm text-muted">The original thinking, from business schools and open courses.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {lesson.goDeeper.map((s) => (
            <SourceLink key={s.url + s.title} s={s} />
          ))}
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Have an idea about this?</h2>
          <p className="text-sm text-muted">Talk it through with the Marketing Coach using this lesson.</p>
        </div>
        <Link href={`/school/coach?lesson=${lesson.id}`} className="btn btn-ghost shrink-0">
          💬 Ask the coach
        </Link>
      </section>

      {!progress.readAt && <MarkReadButton lessonId={lesson.id} />}

      <nav className="flex items-stretch justify-between gap-3 pb-6">
        {prev ? (
          <Link href={`/school/${prev.id}`} className="card flex-1 p-3 text-sm hover:border-brand">
            <span className="block text-xs text-muted">← Previous</span>
            <span className="font-medium">{prev.title}</span>
          </Link>
        ) : (
          <span className="flex-1" />
        )}
        {next ? (
          <Link href={`/school/${next.id}`} className="card flex-1 p-3 text-right text-sm hover:border-brand">
            <span className="block text-xs text-muted">Next →</span>
            <span className="font-medium">{next.title}</span>
          </Link>
        ) : (
          <Link href="/school" className="card flex-1 p-3 text-right text-sm hover:border-brand">
            <span className="block text-xs text-muted">Finished →</span>
            <span className="font-medium">Back to Marketing School</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
