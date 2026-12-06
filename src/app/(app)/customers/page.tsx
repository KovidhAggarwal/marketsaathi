import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { ActionButton } from "@/components/ActionButton";
import { ContactList, Pipeline, PIPELINE } from "@/components/crm/ContactList";
import { ConversationView } from "@/components/crm/ConversationView";
import { CrmForm } from "@/components/crm/CrmForm";
import { DEFAULT_REVIEW_LINK } from "@/lib/crm/templates";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import type { Contact, ContactStage, Intent } from "@/lib/types/crm";
import {
  askForReviews,
  broadcastOffer,
  checkInbox,
  saveFaqAction,
  saveReviewLinkAction,
  sendFollowUps,
} from "./actions";

export const dynamic = "force-dynamic";

const FAQ_TOPICS: { intent: Intent; label: string; hint: string }[] = [
  { intent: "delivery", label: "Delivery", hint: "e.g. Ludhiana mein free delivery 1–2 din mein. Baaki Punjab ₹60, 3–4 din." },
  { intent: "cod", label: "Cash on delivery", hint: "e.g. COD sirf Ludhiana mein available hai." },
  { intent: "bulk_order", label: "Bulk orders", hint: "e.g. 5+ box par 10% off." },
  { intent: "price", label: "Prices", hint: "e.g. Garam masala 200g ₹180, Achaar 500g ₹250." },
  { intent: "availability", label: "Stock", hint: "e.g. Sab items stock mein hain, 2 din mein dispatch." },
];

/** Most urgent first: needs owner, hot leads, then latest activity. */
function sortContacts(cs: Contact[]) {
  const lastAt = (c: Contact) => c.messages.at(-1)?.at ?? c.lastOrderAt ?? c.createdAt;
  const rank = (c: Contact) => (c.needsOwner ? 0 : c.stage === "hot_lead" ? 1 : 2);
  return [...cs].sort((a, b) => rank(a) - rank(b) || lastAt(b).localeCompare(lastAt(a)));
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; stage?: string }>;
}) {
  const user = await requireUser();
  const { c: selectedParam, stage: stageParam } = await searchParams;
  const state = await getAutopilot(user.id);
  const crm = state.crm;
  const stage = PIPELINE.includes(stageParam as ContactStage) ? (stageParam as ContactStage) : undefined;
  const all = sortContacts(crm.contacts);
  const shown = stage ? all.filter((c) => c.stage === stage) : all;
  const selected = crm.contacts.find((c) => c.id === selectedParam) ?? shown[0];
  const waiting = state.core.tasks.filter(
    (t) => t.status === "pending" && (t.type === "approve_reply" || t.type === "approve_broadcast"),
  ).length;
  const lastBroadcast = crm.broadcasts[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Autopilot"
        title="Customers"
        description="Every DM and WhatsApp message in one place. The agent replies, spots hot leads and follows up for you."
      />

      {waiting > 0 && (
        <Link
          href="/approvals"
          className="flex items-center gap-3 rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3 text-sm text-ink-2 transition-colors hover:border-accent/50"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent shadow-xs">
            <Icon name="hand" size={16} />
          </span>
          <span className="flex-1">
            <b className="tabular text-foreground">{waiting}</b> {waiting === 1 ? "message is" : "messages are"} waiting for your OK
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-accent">
            Open Approvals <Icon name="arrowRight" size={14} />
          </span>
        </Link>
      )}

      <Pipeline contacts={crm.contacts} active={stage} />

      <div className="flex flex-wrap gap-2">
        <ActionButton action={checkInbox} pendingText="Reading messages…">
          <Icon name="chat" size={16} /> Check new messages
        </ActionButton>
        <ActionButton action={sendFollowUps} variant="ghost" pendingText="Checking…">
          <Icon name="arrowUpRight" size={15} /> Follow up
        </ActionButton>
        <ActionButton action={broadcastOffer} variant="ghost" pendingText="Preparing…">
          <Icon name="whatsapp" size={15} /> WhatsApp offer to past customers
        </ActionButton>
        <ActionButton action={askForReviews} variant="ghost" pendingText="Checking…">
          <Icon name="star" size={15} /> Ask for reviews
        </ActionButton>
      </div>
      {lastBroadcast && (
        <p className="text-xs text-muted">
          Last WhatsApp offer: {lastBroadcast.status === "sent" ? `sent to ${lastBroadcast.contactIds.length} people` : lastBroadcast.status === "rejected" ? "cancelled" : "waiting for your OK"}.
        </p>
      )}

      {crm.contacts.length === 0 ? (
        <EmptyState icon="chat" title="No conversations yet">
          Tap &ldquo;Check new messages&rdquo; to see what customers are asking.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div className="order-2 md:order-1">
            <ContactList contacts={shown} selectedId={selected?.id} stage={stage} />
          </div>
          <div className="order-1 md:order-2">
            {selected ? <ConversationView contact={selected} /> : <div className="card p-6 text-sm text-muted">Pick a contact.</div>}
          </div>
        </div>
      )}

      <section className="card space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-[-0.01em] text-foreground">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Icon name="book" size={14} />
            </span>
            What the agent knows
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Replies only use your business details, the running campaign and these answers. Anything else, the agent
            says &ldquo;we&apos;ll confirm&rdquo; and asks you.
          </p>
        </div>
        {crm.faqs.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line text-sm">
            {crm.faqs.map((f) => (
              <li key={f.intent} className="px-4 py-2.5 text-ink-2">
                <b className="font-semibold text-foreground">{FAQ_TOPICS.find((t) => t.intent === f.intent)?.label ?? f.intent}:</b> {f.answer}
              </li>
            ))}
          </ul>
        )}
        <CrmForm action={saveFaqAction} submitLabel="Save answer">
          <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
            <select name="intent" className="input" defaultValue="delivery" aria-label="Topic">
              {FAQ_TOPICS.map((t) => (
                <option key={t.intent} value={t.intent}>
                  {t.label}
                </option>
              ))}
            </select>
            <input name="answer" className="input" placeholder={FAQ_TOPICS[0].hint} aria-label="Answer" />
          </div>
        </CrmForm>
        <CrmForm action={saveReviewLinkAction} submitLabel="Save review link">
          <label className="text-sm font-medium text-ink-2" htmlFor="review-link">
            Google review link
          </label>
          <input
            id="review-link"
            name="link"
            className="input mt-1"
            defaultValue={crm.googleReviewLink ?? ""}
            placeholder={DEFAULT_REVIEW_LINK}
          />
          {!crm.googleReviewLink && (
            <p className="mt-1 text-xs text-muted">Until you add it, review requests use a placeholder link.</p>
          )}
        </CrmForm>
      </section>
    </div>
  );
}
