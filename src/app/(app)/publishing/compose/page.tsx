import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { seedPastCustomers } from "@/lib/crm/seed";
import { bestTimeFor, captionSuggestions, igPostedToday } from "@/agent/composer";
import { optedInCount } from "@/agent/tools/crm";
import { formatIst, istDayKey } from "@/connectors/ist";
import { COMPOSE_KINDS, CANNOT_AUTOMATE, type ComposeKind } from "@/lib/publishing/composer-rules";
import { Composer, type ComposerMedia } from "@/components/publishing/compose/Composer";
import { Icon, PageHeader } from "@/components/ui";

/** One composer: write once, tick channels, preview each, post now / schedule / best time. */
export default async function ComposePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  const now = agentNow(s);
  const { day } = await searchParams;

  const media: ComposerMedia[] = s.content.media
    .filter((m) => m.kind === "image_out" || m.kind === "reel_out" || m.kind === "photo" || m.kind === "clip")
    .slice(0, 40)
    .map((m) => ({
      id: m.id,
      kind: m.kind,
      mimeType: m.mimeType,
      width: m.width,
      height: m.height,
      durationSec: m.durationSec,
      label: m.originalName ?? (m.kind === "image_out" ? "Agent-made post image" : m.kind === "reel_out" ? "Agent-made Reel" : m.fileName),
    }));

  const calendar = (user.calendar?.posts ?? []).map((p) => ({ caption: p.caption, hashtags: p.hashtags, date: p.date, day: p.day }));
  const picked = day ? calendar.find((c) => String(c.day) === day) : undefined;
  const suggestions = captionSuggestions(s, calendar, now);

  // Demo contacts appear on the first broadcast; count them the same way so the cost line is honest.
  const crm = structuredClone(s.crm);
  seedPastCustomers(crm, now);
  const optedIn = optedInCount({ ...s, crm });

  const best = Object.fromEntries(COMPOSE_KINDS.map((k) => [k, formatIst(bestTimeFor(k, now))])) as Record<ComposeKind, string>;
  const conn = (k: string) => s.publishing.connections.find((c) => c.key === k);
  const practice = !s.publishing.connections.some((c) => c.status === "connected" && !c.simulated);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/publishing" className="flex items-center gap-1 hover:text-foreground">
            <Icon name="arrowLeft" size={13} /> Posts &amp; Ads
          </Link>
        }
        title="New post"
        description="Write it once, tick where it goes, press one button. No need to open Meta Business Suite."
      />
      {practice && (
        <p className="card-quiet flex items-center gap-2 px-4 py-3 text-sm text-ink-2">
          <Icon name="plug" size={16} className="shrink-0 text-subtle" />
          <span>
            Practice mode: posts are simulated until you{" "}
            <Link href="/connections" className="link">
              connect your accounts
            </Link>
            . Everything else works the same.
          </span>
        </p>
      )}

      <Composer
        media={media}
        suggestions={suggestions}
        initial={picked ? { caption: picked.caption, hashtags: picked.hashtags } : undefined}
        optedIn={optedIn}
        igPostedToday={igPostedToday(s, now)}
        bestTime={best}
        minDateTime={`${istDayKey(now)}T00:00`}
        connected={{
          facebook: conn("facebook")?.status === "connected",
          instagram: conn("instagram")?.status === "connected",
          google: conn("google")?.status === "connected",
          whatsapp: conn("whatsapp")?.status === "connected",
        }}
      />

      <section className="card-quiet space-y-2 p-5 text-sm" aria-labelledby="cannot">
        <h2 id="cannot" className="flex items-center gap-2 font-semibold text-foreground">
          <Icon name="alert" size={16} className="text-subtle" />
          Where no app can post (not just us)
        </h2>
        <ul className="space-y-1">
          {CANNOT_AUTOMATE.map((x) => (
            <li key={x.what}>
              <b className="text-ink-2">{x.what}:</b> <span className="text-muted">{x.why}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Instagram also limits each account to 100 posts a day through apps. Plenty for a shop, and we check it before posting.
        </p>
      </section>
    </div>
  );
}
