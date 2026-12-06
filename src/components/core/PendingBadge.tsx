import Link from "next/link";
import { currentUserId } from "@/lib/session";
import { countTasks } from "@/lib/store/queries";

/**
 * Server component: "✋ 3 waiting for you" pill linking to /approvals. Renders nothing when 0.
 * Pass userId if you have it; otherwise it reads the signed-in user's cookie.
 * Usage: <PendingBadge /> or <PendingBadge compact />
 */
export async function PendingBadge({ userId, compact = false }: { userId?: string; compact?: boolean }) {
  const id = userId ?? (await currentUserId());
  if (!id) return null;
  const count = await countTasks(id, "pending");
  if (count === 0) return null;
  return (
    <Link
      href="/approvals"
      className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-white"
      title={`${count} request${count === 1 ? "" : "s"} waiting for your OK`}
    >
      ✋ {count}
      {!compact && <span className="font-normal">waiting for you</span>}
    </Link>
  );
}
