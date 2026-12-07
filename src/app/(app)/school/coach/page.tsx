import Link from "next/link";
import { requireUser } from "@/lib/session";
import { aiMode } from "@/lib/ai/provider";
import { COSTS } from "@/lib/plans";
import { LESSONS, getLesson } from "@/lib/school/curriculum";
import { getSchool } from "@/lib/school/store";
import { ownerFacts } from "@/lib/school/coach";
import { CoachChat } from "./coach-chat";
import { Icon, PageHeader } from "@/components/ui";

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
      <PageHeader
        eyebrow={
          <Link href="/school" className="flex items-center gap-1 hover:text-foreground">
            <Icon name="arrowLeft" size={13} /> Marketing School
          </Link>
        }
        title="Marketing Coach"
        description={
          <>
            Bounce ideas off a coach who knows {f.brand}, your customers and every lesson. Expect honest push-back and clear next
            steps.{" "}
            <span className="badge tabular whitespace-nowrap align-[1px]">
              <Icon name="coin" size={11} /> {COSTS.coachMessage} credit per reply
            </span>
          </>
        }
      />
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
