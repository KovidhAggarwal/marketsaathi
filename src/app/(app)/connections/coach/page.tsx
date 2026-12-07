import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { ActionButton } from "@/components/ActionButton";
import { ChatCoach } from "@/components/publishing/connect/ChatCoach";
import { getAccount } from "@/lib/meta/accounts";
import { metaChecks, whatsappChecks } from "@/lib/meta/checks";
import { coachView, progressCount, DEFAULT_SETUP } from "@/lib/meta/coach";
import { metaMode } from "@/lib/meta/config";
import { setCoachLang } from "../actions";
import { Icon, PageHeader } from "@/components/ui";

/** The setup coach as a chat: one question at a time, same steps and checks as /connections. */
export default async function CoachPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const setup = state.publishing.setup ?? DEFAULT_SETUP;
  const [meta, wa] = await Promise.all([getAccount(user.id, "meta"), getAccount(user.id, "whatsapp")]);
  const view = coachView(setup, [...metaChecks(meta, { wantsAds: setup.wantsAds }), ...whatsappChecks(wa)]);
  const { done, total } = progressCount(view);
  const hi = setup.lang === "hi";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        eyebrow={
          <Link href="/connections" className="flex items-center gap-1 hover:text-foreground">
            <Icon name="arrowLeft" size={13} /> {hi ? "Accounts jodiye" : "Connect accounts"}
          </Link>
        }
        title="Setup coach"
        description={
          <>
            <span className="tabular">
              {done} / {total}
            </span>{" "}
            {hi ? "ho gaye" : "done"} ·{" "}
            <Link href="/connections" className="link">
              {hi ? "Saare steps ek saath dekhiye" : "See all steps at once"}
            </Link>
          </>
        }
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-sm shadow-card" role="group" aria-label="Language">
            <ActionButton action={setCoachLang.bind(null, "en")} variant={hi ? "ghost" : "primary"} pendingText="…">
              English
            </ActionButton>
            <ActionButton action={setCoachLang.bind(null, "hi")} variant={hi ? "primary" : "ghost"} pendingText="…">
              Hinglish
            </ActionButton>
          </div>
        }
      />
      <ChatCoach
        steps={view.map((v) => ({ step: v.step, status: v.status, fix: v.fix }))}
        lang={setup.lang}
        connectMetaHref="/api/connect/meta/start"
        connectWhatsAppHref={metaMode() === "mock" ? "/api/connect/whatsapp/start" : null}
      />
    </div>
  );
}
