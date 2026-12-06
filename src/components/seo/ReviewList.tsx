import type { GbpReview } from "@/lib/types/intel";
import { shortDate } from "@/lib/seo/format";
import { Stars } from "./parts";

export function ReviewList({ reviews }: { reviews: GbpReview[] }) {
  if (!reviews.length) return <p className="card-quiet px-5 py-6 text-sm text-muted">No reviews yet. Happy customers will be asked to leave one.</p>;
  return (
    <ul className="space-y-3">
      {reviews.map((r) => (
        <li key={r.id} className={`card p-4 sm:p-5 ${r.flagged ? "ring-1 ring-danger/30" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-ink-2">
                {r.author[0]}
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">{r.author}</p>
                <p className="text-xs text-muted">{shortDate(r.at)}</p>
              </div>
            </div>
            <Stars rating={r.rating} size="text-sm" />
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-2">{r.text}</p>
          {r.flagged && (
            <p className="mt-2 rounded-lg bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger">
              Unhappy customer. Please call or WhatsApp them personally.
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
