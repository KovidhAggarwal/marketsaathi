import Link from "next/link";
import type { Contact, ContactStage } from "@/lib/types/crm";
import { STAGE_LABEL, STAGE_ONE } from "@/lib/crm/contacts";

const TAG_STYLE: Record<string, string> = {
  "hot lead": "badge-brand",
  "needs you": "badge-warn",
  complaint: "badge-danger",
};

export function TagList({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t} className={`badge text-[11px] ${TAG_STYLE[t] ?? ""}`}>
          {t}
        </span>
      ))}
    </div>
  );
}

export const PIPELINE: ContactStage[] = ["lead", "hot_lead", "customer", "repeat"];

export function Pipeline({ contacts, active }: { contacts: Contact[]; active?: ContactStage }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {PIPELINE.map((stage) => {
        const n = contacts.filter((c) => c.stage === stage).length;
        const on = active === stage;
        return (
          <Link
            key={stage}
            href={on ? "/customers" : `/customers?stage=${stage}`}
            className={`card p-4 transition-colors sm:p-5 ${on ? "border-brand ring-2 ring-brand/25" : "hover:border-line-strong"}`}
          >
            <p className="text-[13px] font-medium text-muted">{STAGE_LABEL[stage]}</p>
            <p className="tabular mt-2 font-display text-[1.75rem] font-semibold leading-none text-foreground">{n}</p>
          </Link>
        );
      })}
    </div>
  );
}

function lastMessage(c: Contact) {
  return c.messages.at(-1);
}

export function ContactList({
  contacts,
  selectedId,
  stage,
}: {
  contacts: Contact[];
  selectedId?: string;
  stage?: ContactStage;
}) {
  if (!contacts.length) {
    return <div className="card-quiet px-5 py-6 text-center text-sm text-muted">Nobody here yet.</div>;
  }
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {contacts.map((c) => {
        const last = lastMessage(c);
        const href = `/customers?${new URLSearchParams({ ...(stage ? { stage } : {}), c: c.id })}`;
        return (
          <li key={c.id}>
            <Link
              href={href}
              className={`block px-4 py-3 transition-colors ${c.id === selectedId ? "bg-brand-soft/60 shadow-[inset_3px_0_0_var(--brand)]" : "hover:bg-surface-2/60"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium text-foreground">{c.name}</p>
                <span className="shrink-0 text-[11px] text-subtle">{STAGE_ONE[c.stage]}</span>
              </div>
              <p className="truncate text-xs text-muted">
                {last ? `${last.from === "customer" ? "" : "↩ "}${last.text}` : c.city ?? c.source}
              </p>
              <TagList tags={c.tags} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
