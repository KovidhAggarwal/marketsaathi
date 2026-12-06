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
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold">💬 {hi ? "Setup coach" : "Setup coach"}</h1>
          <p className="text-sm text-muted">
            {done} / {total} {hi ? "ho gaye" : "done"} ·{" "}
            <Link href="/connections" className="underline">
              {hi ? "Saare steps ek saath dekhiye" : "See all steps at once"}
            </Link>
          </p>
        </div>
        <div className="flex gap-1 text-sm">
          <ActionButton action={setCoachLang.bind(null, "en")} variant={hi ? "ghost" : "primary"} pendingText="…">
            English
          </ActionButton>
          <ActionButton action={setCoachLang.bind(null, "hi")} variant={hi ? "primary" : "ghost"} pendingText="…">
            Hinglish
          </ActionButton>
        </div>
      </header>
      <ChatCoach
        steps={view.map((v) => ({ step: v.step, status: v.status, fix: v.fix }))}
        lang={setup.lang}
        connectMetaHref="/api/connect/meta/start"
        connectWhatsAppHref={metaMode() === "mock" ? "/api/connect/whatsapp/start" : null}
      />
    </div>
  );
}
