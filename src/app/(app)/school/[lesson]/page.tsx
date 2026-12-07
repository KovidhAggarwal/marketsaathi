import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getLesson, getModule, neighbours, MODULES, type FactStatus, type Source } from "@/lib/school/curriculum";
import { getSchool } from "@/lib/school/store";
import { LessonQuiz } from "../quiz";
import { ExerciseActions, MarkReadButton } from "../lesson-actions";
import { ButtonLink, Icon, type IconName } from "@/components/ui";

const STATUS: Record<FactStatus, { label: string; cls: string; icon: IconName }> = {
  verified: { label: "Facts checked in sources", cls: "badge-ok", icon: "check" },
  approx: { label: "Widely reported; details may vary", cls: "badge-warn", icon: "info" },
  unverified: { label: "Not confirmed", cls: "badge-danger", icon: "alert" },
  opinion: { label: "Our reading of the story", cls: "badge-info", icon: "chat" },
};

const SOURCE_ICON: Record<string, IconName> = { "free course": "school", reference: "book", research: "search" };

function SourceLink({ s }: { s: Source }) {
  return (
    <a
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-2.5 rounded-xl border border-line p-3 text-sm transition-colors hover:border-line-strong hover:bg-surface-2/60"
    >
      <Icon name={SOURCE_ICON[s.kind] ?? "globe"} size={16} className="mt-0.5 shrink-0 text-subtle" />
      <span className="min-w-0">
        <span className="block font-medium text-foreground">
          {s.title} <Icon name="arrowUpRight" size={12} className="inline align-[-1px] text-subtle" />
        </span>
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
      <nav className="eyebrow flex flex-wrap items-center gap-1.5">
        <Link href="/school" className="flex items-center gap-1 hover:text-foreground">
          <Icon name="arrowLeft" size={13} /> Marketing School
        </Link>
        <Icon name="chevronRight" size={12} className="text-subtle" />
        <span>
          Module {modIndex}: {mod.title}
        </span>
      </nav>

      <header>
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight text-foreground sm:text-[2rem]">{lesson.title}</h1>
        <p className="mt-2 text-[17px] leading-relaxed text-muted">{lesson.hook}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="badge">
            <Icon name="clock" size={12} /> {lesson.minutes} min
          </span>
          <span className="badge badge-brand">
            <Icon name="bulb" size={12} /> {lesson.framework}
          </span>
          {progress.quiz && (
            <span className="badge badge-ok tabular">
              <Icon name="check" size={12} /> Quiz {progress.quiz.score}/{progress.quiz.total}
            </span>
          )}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
          <Icon name="school" size={13} className="mt-px shrink-0 text-subtle" /> Where it&apos;s taught: {lesson.taughtIn}
        </p>
      </header>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-[-0.01em]">The idea</h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-2">
          {lesson.idea.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="mt-5 rounded-xl bg-surface-2 p-4">
          <h3 className="eyebrow">Remember</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
            {lesson.keyPoints.map((k) => (
              <li key={k} className="flex gap-2">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-brand" />
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-line p-5 sm:px-6">
          <p className="eyebrow">Real example</p>
          <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em]">{lesson.example.brand}</h2>
          <span className={`badge mt-2 ${status.cls}`}>
            <Icon name={status.icon} size={12} /> {status.label}
          </span>
        </div>
        <div className="space-y-3 p-5 sm:px-6">
          <p className="text-[15px] leading-relaxed text-ink-2">{lesson.example.story}</p>
          <p className="rounded-xl border-l-[3px] border-accent bg-accent-soft p-3 text-sm text-ink-2">
            <b className="text-foreground">The lesson for you:</b> {lesson.example.lesson}
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>Sources:</span>
            {lesson.example.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-foreground">
                {s.title}
              </a>
            ))}
          </div>
          {lesson.example.playbookBrand && (
            <Link href="/playbook" className="link inline-flex items-center gap-1 text-sm">
              See more brand stories in Brand Playbooks <Icon name="arrowRight" size={14} />
            </Link>
          )}
        </div>
      </section>

      <section className="card p-5 ring-1 ring-brand/15 sm:p-6">
        <p className="eyebrow !text-brand">Do this in your shop this week</p>
        <h2 className="mt-1 font-display text-xl font-semibold tracking-[-0.02em]">{lesson.exercise.title}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <span className="badge">
            <Icon name="clock" size={12} /> {lesson.exercise.time}
          </span>
          <span className="badge">
            <Icon name="rupee" size={12} /> {lesson.exercise.cost}
          </span>
        </div>
        <ol className="mt-4 space-y-2.5">
          {lesson.exercise.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong">
                {i + 1}
              </span>
              <span className="pt-0.5 text-ink-2">{s}</span>
            </li>
          ))}
        </ol>
        <ExerciseActions lessonId={lesson.id} done={!!progress.exerciseDoneAt} handed={!!progress.handedAt} />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-[-0.01em]">
          <Icon name="edit" size={16} className="text-subtle" /> Quick check
        </h2>
        <p className="text-sm text-muted">3 questions. No pressure: you can try again.</p>
        <LessonQuiz lessonId={lesson.id} questions={lesson.quiz} best={progress.quiz ?? null} />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-[-0.01em]">
          <Icon name="book" size={16} className="text-subtle" /> Go deeper (free)
        </h2>
        <p className="text-sm text-muted">The original thinking, from business schools and open courses.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {lesson.goDeeper.map((s) => (
            <SourceLink key={s.url + s.title} s={s} />
          ))}
        </div>
      </section>

      <section className="card-quiet flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Have an idea about this?</h2>
          <p className="text-sm text-muted">Talk it through with the Marketing Coach using this lesson.</p>
        </div>
        <ButtonLink href={`/school/coach?lesson=${lesson.id}`} variant="ghost" icon="chat" className="shrink-0">
          Ask the coach
        </ButtonLink>
      </section>

      {!progress.readAt && <MarkReadButton lessonId={lesson.id} />}

      <nav className="flex items-stretch justify-between gap-3 pb-6">
        {prev ? (
          <Link href={`/school/${prev.id}`} className="card card-hover flex-1 p-3 text-sm sm:p-4">
            <span className="eyebrow block">Previous</span>
            <span className="mt-0.5 block font-medium text-foreground">{prev.title}</span>
          </Link>
        ) : (
          <span className="flex-1" />
        )}
        {next ? (
          <Link href={`/school/${next.id}`} className="card card-hover flex-1 p-3 text-right text-sm sm:p-4">
            <span className="eyebrow block">Next</span>
            <span className="mt-0.5 block font-medium text-foreground">{next.title}</span>
          </Link>
        ) : (
          <Link href="/school" className="card card-hover flex-1 p-3 text-right text-sm sm:p-4">
            <span className="eyebrow block">Finished</span>
            <span className="mt-0.5 block font-medium text-foreground">Back to Marketing School</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
