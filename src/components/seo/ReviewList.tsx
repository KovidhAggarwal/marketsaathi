import type { GbpReview } from "@/lib/types/intel";
import { shortDate } from "@/lib/seo/format";
import { Stars } from "./parts";

export function ReviewList({ reviews }: { reviews: GbpReview[] }) {
  if (!reviews.length) return <p className="card p-6 text-center text-muted">No reviews yet. Happy customers will be asked to leave one.</p>;
  return (
    <ul className="space-y-3">
      {reviews.map((r) => (
        <li key={r.id} className={`card p-4 ${r.flagged ? "border-red-300" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                {r.author[0]}
              </span>
              <div>
                <p className="text-sm font-semibold">{r.author}</p>
                <p className="text-xs text-muted">{shortDate(r.at)}</p>
              </div>
            </div>
            <Stars rating={r.rating} size="text-sm" />
          </div>
          <p className="mt-2 text-sm">{r.text}</p>
          {r.flagged && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
              ⚠️ Unhappy customer. Please call or WhatsApp them personally.
            </p>
          )}
          {r.reply ? (
            <div className="mt-3 border-l-2 border-ok pl-3 text-sm">
              <p className="text-xs font-semibold text-ok">Your reply{r.repliedAt ? ` · ${shortDate(r.repliedAt)}` : ""}</p>
              <p className="mt-0.5 text-muted">{r.reply}</p>
            </div>
          ) : r.draftReply ? (
            <div className="mt-3 border-l-2 border-accent pl-3 text-sm">
              <p className="text-xs font-semibold text-accent">Reply drafted: waiting for your OK</p>
              <p className="mt-0.5 text-muted">{r.draftReply}</p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted">{r.ownerSkipped ? "You chose not to reply." : "The agent will reply soon."}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
