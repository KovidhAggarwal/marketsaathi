import Link from "next/link";
import { requireUser } from "@/lib/session";
import { LESSONS, MODULES, getLesson, orderedLessons } from "@/lib/school/curriculum";
import { getSchool, lessonDone } from "@/lib/school/store";
import { COSTS } from "@/lib/plans";
import { ButtonLink, Icon, PageHeader } from "@/components/ui";

export default async function SchoolPage() {
  const user = await requireUser();
  const school = await getSchool(user.id);
  const done = LESSONS.filter((l) => lessonDone(school.progress[l.id])).length;
  const pct = Math.round((done / LESSONS.length) * 100);
  const next = orderedLessons().find((l) => !lessonDone(school.progress[l.id]));
  const totalMinutes = LESSONS.reduce((n, l) => n + l.minutes, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={
          <>
            <Icon name="school" size={13} /> Marketing School
          </>
        }
        title="Learn marketing like a B-school, in 7 minutes a day"
        description="The big ideas taught at IIM, Harvard, Wharton and MIT, rewritten in simple words for your shop. Each lesson has a real Indian example, a “do this week” task and a quick quiz. Free."
      />

      <section className="card flex flex-col gap-5 p-5 sm:p-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0 flex-1 xl:max-w-xs">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-foreground">
              <span className="tabular">{done}</span> of <span className="tabular">{LESSONS.length}</span> lessons done
            </span>
            <span className="tabular text-muted">{pct}%</span>
          </div>
          <div className="progress mt-2">
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">About {totalMinutes} minutes in all.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {next ? (
            <ButtonLink href={`/school/${next.id}`} variant="primary" iconRight="arrowRight">
              {done === 0 ? "Start lesson 1" : "Continue"}: {next.title}
            </ButtonLink>
          ) : (
            <span className="badge badge-ok !px-3 !py-1.5 !text-sm">
              <Icon name="star" size={14} /> All lessons done!
            </span>
          )}
          <ButtonLink href="/school/coach" variant="ghost" icon="chat">
            Ask the Marketing Coach
          </ButtonLink>
        </div>
      </section>

      <section className="space-y-5">
        {MODULES.map((m, mi) => {
          const lessons = m.lessonIds.map((id) => getLesson(id)!);
          const mDone = lessons.filter((l) => lessonDone(school.progress[l.id])).length;
          return (
            <div key={m.id} className="card overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-5 pb-3 sm:px-6">
                <div>
                  <p className="eyebrow">Module {mi + 1}</p>
                  <h2 className="mt-1 text-base font-semibold tracking-[-0.01em] text-foreground">{m.title}</h2>
                  <p className="mt-0.5 text-sm text-muted">{m.blurb}</p>
                </div>
                <span className={`badge tabular shrink-0 ${mDone === lessons.length ? "badge-ok" : ""}`}>
                  {mDone}/{lessons.length}
                </span>
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {lessons.map((l) => {
                  const p = school.progress[l.id];
                  const isDone = lessonDone(p);
                  const n = orderedLessons().findIndex((x) => x.id === l.id) + 1;
                  return (
                    <li key={l.id}>
                      <Link href={`/school/${l.id}`} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/60 sm:px-6">
                        <span
                          className={`tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                            isDone ? "bg-ok-soft text-ok" : "bg-surface-2 text-ink-2"
                          }`}
                        >
                          {isDone ? <Icon name="check" size={15} strokeWidth={2.25} /> : n}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-foreground">{l.title}</span>
                          <span className="block truncate text-sm text-muted">{l.hook}</span>
                        </span>
                        <span className="hidden shrink-0 text-right text-xs text-muted sm:block">
                          <span className="tabular">{l.minutes} min</span>
                          {p?.quiz && (
                            <span className="tabular block font-semibold text-ok">
                              Quiz {p.quiz.score}/{p.quiz.total}
                            </span>
                          )}
                        </span>
                        <Icon name="chevronRight" size={16} className="shrink-0 text-subtle transition-colors group-hover:text-foreground" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="card flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Icon name="chat" size={19} />
          </span>
          <div>
            <h2 className="font-semibold text-foreground">Marketing Coach</h2>
            <p className="text-sm text-muted">
              Bounce an idea off a coach who knows your brand and these lessons. It will push back, apply a framework and give you
              next steps.
            </p>
          </div>
        </div>
        <ButtonLink href="/school/coach" variant="ghost" className="shrink-0">
          Open the coach
          <span className="tabular rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-muted">{COSTS.coachMessage} credit/reply</span>
        </ButtonLink>
      </section>

      <p className="text-xs text-subtle">
        Lessons are our own simple explanations of frameworks taught in business schools; every lesson links to the free original
        material (MIT OpenCourseWare, IIM Bangalore and NPTEL on SWAYAM, Coursera audit courses, HBS, Wharton, Kellogg and Stanford
        articles). We don&apos;t copy paid cases or lecture slides.
      </p>
    </div>
  );
}
