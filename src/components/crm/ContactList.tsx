import Link from "next/link";
import type { Contact, ContactStage } from "@/lib/types/crm";
import { STAGE_LABEL, STAGE_ONE } from "@/lib/crm/contacts";

const TAG_STYLE: Record<string, string> = {
  "hot lead": "bg-brand text-white",
  "needs you": "bg-accent/25 text-foreground",
  complaint: "bg-red-100 text-red-800",
};

export function TagList({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t} className={`rounded-full px-2 py-0.5 text-[11px] ${TAG_STYLE[t] ?? "bg-brand-soft text-muted"}`}>
          {t === "hot lead" ? "🔥 hot lead" : t}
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
            className={`card p-4 transition ${on ? "border-brand ring-2 ring-brand/30" : "hover:bg-brand-soft"}`}
          >
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-sm text-muted">
              {stage === "hot_lead" ? "🔥 " : ""}
              {STAGE_LABEL[stage]}
            </p>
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
    return <div className="card p-6 text-center text-sm text-muted">Nobody here yet.</div>;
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
              className={`block p-3 ${c.id === selectedId ? "bg-brand-soft" : "hover:bg-brand-soft/60"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium">{c.name}</p>
                <span className="shrink-0 text-[11px] text-muted">{STAGE_ONE[c.stage]}</span>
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
