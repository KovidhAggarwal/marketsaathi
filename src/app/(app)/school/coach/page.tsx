import Link from "next/link";
import { requireUser } from "@/lib/session";
import { aiMode } from "@/lib/ai/provider";
import { COSTS } from "@/lib/plans";
import { LESSONS, getLesson } from "@/lib/school/curriculum";
import { getSchool } from "@/lib/school/store";
import { ownerFacts } from "@/lib/school/coach";
import { CoachChat } from "./coach-chat";

export default async function CoachPage({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  const user = await requireUser();
  const { lesson: lessonParam } = await searchParams;
  const lesson = lessonParam ? getLesson(lessonParam) : undefined;
  const school = await getSchool(user.id);
  const f = ownerFacts(user);

  const starters = lesson
    ? [
        `How do I use “${lesson.title}” for ${f.product}?`,
        `Here's my plan for “${lesson.exercise.title}”: …`,
        `What's the biggest mistake people make with this?`,
      ]
    : [
        "Should I give 20% off for Diwali?",
        `Who should my customer be in ${f.city}?`,
        "How do I get my first 50 repeat customers?",
        "My Reels get views but no orders. Why?",
      ];

  // Lesson titles for the chips under coach replies.
  const titles = Object.fromEntries(LESSONS.map((l) => [l.id, l.title]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <nav className="text-sm text-muted">
        <Link href="/school" className="hover:text-brand">
          🎓 Marketing School
        </Link>{" "}
        › Marketing Coach
      </nav>
      <header>
        <h1 className="font-display text-3xl font-bold">💬 Marketing Coach</h1>
        <p className="mt-1 text-muted">
          Bounce ideas off a coach who knows {f.brand}, your customers and every lesson. Expect honest push-back and clear next
          steps. <span className="whitespace-nowrap">🪙 {COSTS.coachMessage} credit per reply.</span>
        </p>
      </header>
      <CoachChat
        initial={school.chat}
        starters={starters}
        lessonId={lesson?.id}
        lessonTitle={lesson?.title}
        titles={titles}
        mode={aiMode()}
        credits={user.credits}
        cost={COSTS.coachMessage}
      />
    </div>
  );
}
