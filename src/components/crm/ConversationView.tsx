import Link from "next/link";
import type { Contact, Message } from "@/lib/types/crm";
import { STAGE_ONE } from "@/lib/crm/contacts";
import { recordOrderAction, ownerReplyAction, toggleOptInAction } from "@/app/(app)/customers/actions";
import { ActionButton } from "@/components/ActionButton";
import { CrmForm } from "./CrmForm";
import { TagList } from "./ContactList";

const CHANNEL: Record<Message["channel"], string> = {
  instagram_dm: "Instagram DM",
  instagram_comment: "Instagram comment",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
};

const KIND: Record<NonNullable<Message["kind"]>, string> = {
  reply: "reply",
  follow_up: "follow-up",
  reorder: "reorder reminder",
  broadcast: "offer broadcast",
  review_request: "review request",
  owner_answer: "your answer",
};

function time(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function Bubble({ m }: { m: Message }) {
  const mine = m.from !== "customer";
  const waiting = m.status === "awaiting_approval";
  const who = m.from === "customer" ? "Customer" : m.from === "agent" ? "Agent" : "You";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
          mine
            ? waiting
              ? "rounded-br-md border border-dashed border-brand/60 bg-surface"
              : "rounded-br-md bg-[#e9f7e4] text-ink-2"
            : "rounded-bl-md border border-line bg-surface"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{m.text}</p>
        <p className="mt-1 text-[11px] text-muted">
          {who}
          {m.kind ? ` · ${KIND[m.kind]}` : ""} · {CHANNEL[m.channel]} · {time(m.at)}
          {waiting && (
            <>
              {" · "}
              <Link href="/approvals" className="link font-semibold">
                waiting for your OK
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function ConversationView({ contact }: { contact: Contact }) {
  const c = contact;
  return (
    <div className="card flex flex-col">
      <div className="border-b border-line p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">{c.name}</h2>
            <p className="text-xs text-muted">
              {[c.handle, c.phone, c.city, `via ${c.source}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span className="badge badge-brand">
            {STAGE_ONE[c.stage]}
          </span>
        </div>
        <TagList tags={c.tags} />
        <p className="tabular mt-2 text-xs text-muted">
          {c.totalOrders} {c.totalOrders === 1 ? "order" : "orders"} · ₹{c.totalSpentInr.toLocaleString("en-IN")} spent
          {c.lastOrderAt ? ` · last order ${time(c.lastOrderAt)}` : ""} · {c.optedIn ? "gets WhatsApp offers" : "no WhatsApp offers"}
        </p>
        {c.needsOwner && (
          <p className="mt-3 rounded-xl bg-accent-soft px-3 py-2 text-sm leading-relaxed text-ink-2">
            They asked something I couldn&apos;t answer from your details. Reply below or answer it in{" "}
            <Link href="/approvals" className="font-semibold underline">
              Approvals
            </Link>
            .
          </p>
        )}
      </div>

      <div className="max-h-[28rem] space-y-2 overflow-y-auto bg-surface-2/40 p-4">
        {c.messages.length === 0 ? (
          <p className="text-sm text-muted">No messages yet.</p>
        ) : (
          c.messages.map((m) => <Bubble key={m.id} m={m} />)
        )}
      </div>

      <div className="space-y-4 border-t border-line p-4 sm:p-5">
        <CrmForm action={ownerReplyAction} submitLabel="Send as me" pendingLabel="Sending…">
          <input type="hidden" name="contactId" value={c.id} />
          <label className="text-sm font-medium text-ink-2" htmlFor={`reply-${c.id}`}>
            Reply yourself
          </label>
          <textarea id={`reply-${c.id}`} name="text" rows={2} className="input mt-1" placeholder="Type your message…" />
        </CrmForm>

        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">
            {c.totalOrders ? "Record another order" : "Mark as customer / record order"}
          </summary>
          <CrmForm action={recordOrderAction} submitLabel="Save order" className="mt-3">
            <input type="hidden" name="contactId" value={c.id} />
            <div className="grid gap-2 sm:grid-cols-2">
              <input name="amount" inputMode="numeric" className="input" placeholder="Amount ₹ e.g. 599" required />
              <input name="note" className="input" placeholder="What did they buy? (optional)" />
            </div>
          </CrmForm>
        </details>

        <ActionButton action={toggleOptInAction.bind(null, c.id)} variant="ghost" pendingText="Saving…">
          {c.optedIn ? "Stop WhatsApp offers" : "Allow WhatsApp offers"}
        </ActionButton>
      </div>
    </div>
  );
}
