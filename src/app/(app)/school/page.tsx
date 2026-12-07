import Link from "next/link";
import { requireUser } from "@/lib/session";
import { LESSONS, MODULES, getLesson, orderedLessons } from "@/lib/school/curriculum";
import { getSchool, lessonDone } from "@/lib/school/store";
import { COSTS } from "@/lib/plans";

export default async function SchoolPage() {
  const user = await requireUser();
  const school = await getSchool(user.id);
  const done = LESSONS.filter((l) => lessonDone(school.progress[l.id])).length;
  const pct = Math.round((done / LESSONS.length) * 100);
  const next = orderedLessons().find((l) => !lessonDone(school.progress[l.id]));
  const totalMinutes = LESSONS.reduce((n, l) => n + l.minutes, 0);

  return (
    <div className="space-y-6">
      <header className="card overflow-hidden">
        <div className="bg-gradient-to-br from-brand to-[#9a3412] p-5 text-white md:p-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/80">Marketing School</p>
          <h1 className="mt-1 font-display text-3xl font-bold md:text-4xl">🎓 Learn marketing like a B-school, in 7 minutes a day</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/90">
            The big ideas taught at IIM, Harvard, Wharton and MIT, rewritten in simple words for your shop. Each lesson has a real
            Indian example, a “do this week” task and a quick quiz. Free.
          </p>
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-medium text-white/90">
              <span>
                {done} of {LESSONS.length} lessons done
              </span>
              <span>{pct}%</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {next ? (
              <Link href={`/school/${next.id}`} className="btn bg-white text-brand hover:bg-brand-soft">
                {done === 0 ? "Start lesson 1" : "Continue"}: {next.title} →
              </Link>
            ) : (
              <span className="btn bg-white text-brand">🏆 All lessons done!</span>
            )}
            <Link href="/school/coach" className="btn border border-white/50 text-white hover:bg-white/10">
              💬 Ask the Marketing Coach
            </Link>
          </div>
        </div>
      </header>

      <section className="space-y-5">
        {MODULES.map((m, mi) => {
          const lessons = m.lessonIds.map((id) => getLesson(id)!);
          const mDone = lessons.filter((l) => lessonDone(school.progress[l.id])).length;
          return (
            <div key={m.id} className="card p-4 md:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Module {mi + 1}</p>
                  <h2 className="font-display text-xl font-bold">
                    {m.emoji} {m.title}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">{m.blurb}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    mDone === lessons.length ? "bg-ok/10 text-ok" : "bg-brand-soft text-brand"
                  }`}
                >
                  {mDone}/{lessons.length}
                </span>
              </div>
              <ul className="mt-4 divide-y divide-line">
                {lessons.map((l) => {
                  const p = school.progress[l.id];
                  const isDone = lessonDone(p);
                  return (
                    <li key={l.id}>
                      <Link href={`/school/${l.id}`} className="group flex items-center gap-3 py-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${
                            isDone ? "bg-ok/10" : "bg-brand-soft"
                          }`}
                        >
                          {isDone ? "✅" : l.emoji}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold group-hover:text-brand">{l.title}</span>
                          <span className="block truncate text-sm text-muted">{l.hook}</span>
                        </span>
                        <span className="hidden shrink-0 text-right text-xs text-muted sm:block">
                          {l.minutes} min
                          {p?.quiz && (
                            <span className="block font-semibold text-ok">
                              Quiz {p.quiz.score}/{p.quiz.total}
                            </span>
                          )}
                        </span>
                        <span className="text-muted group-hover:text-brand">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="card flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold">💬 Marketing Coach</h2>
          <p className="text-sm text-muted">
            Bounce an idea off a coach who knows your brand and these lessons. It will push back, apply a framework and give you
            next steps.
          </p>
        </div>
        <Link href="/school/coach" className="btn btn-primary shrink-0">
          Open the coach <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs">🪙 {COSTS.coachMessage}/msg</span>
        </Link>
      </section>

      <p className="text-xs text-muted">
        About {totalMinutes} minutes in all. Lessons are our own simple explanations of frameworks taught in business schools;
        every lesson links to the free original material (MIT OpenCourseWare, IIM Bangalore and NPTEL on SWAYAM, Coursera
        audit courses, HBS, Wharton, Kellogg and Stanford articles). We don&apos;t copy paid cases or lecture slides.
      </p>
    </div>
  );
}
