import { requireUser } from "@/lib/session";
import { COSTS } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { generateCalendar } from "@/app/actions";
import { PostCard } from "./post-card";

export default async function CalendarPage() {
  const user = await requireUser();
  const cal = user.calendar;
  const reels = cal?.posts.filter((p) => p.format === "Reel").length ?? 0;
  const fests = cal?.posts.filter((p) => p.festival).length ?? 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">🗓️ Content Calendar</h1>
          <p className="mt-1 text-muted">30 days of posts: what to shoot, what to write, which hashtags and when to post.</p>
        </div>
        <ActionButton
          action={generateCalendar}
          cost={COSTS.calendar}
          pendingText="Planning 30 days…"
          variant={cal ? "ghost" : "primary"}
        >
          {cal ? "New 30-day plan" : "Plan my next 30 days"}
        </ActionButton>
      </header>

      {!cal ? (
        <div className="card p-10 text-center text-muted">
          <p className="text-4xl">🗓️</p>
          <p className="mt-3">Get a full month of post ideas with captions in your language, including festival posts.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Posts" value={cal.posts.length} />
            <Stat label="Reels" value={reels} />
            <Stat label="Festival posts" value={fests} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cal.posts.map((p) => (
              <PostCard key={p.day} post={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="tabular mt-2 font-display text-[1.75rem] font-semibold leading-none text-foreground">{value}</p>
    </div>
  );
}
