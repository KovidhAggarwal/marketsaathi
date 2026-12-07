"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CHANNEL_NAME,
  COMPOSE_CHANNELS,
  COMPOSE_KINDS,
  KIND_NAME,
  channelChecks,
  channelSupports,
  defaultCaption,
  hasErrors,
  whatsappCost,
  type Check,
  type ComposeChannel,
  type ComposeKind,
  type MediaInfo,
} from "@/lib/publishing/composer-rules";
import { submitCompose } from "@/app/(app)/publishing/compose/actions";
import { Icon } from "@/components/ui/Icon";
import { CHANNEL_ICON } from "../channel-icons";

export type ComposerMedia = MediaInfo & { label: string };
type Suggestion = { caption: string; hashtags: string[]; from: string };
type When = "now" | "schedule" | "best";

const isVideo = (m: MediaInfo) => m.mimeType.startsWith("video/") || m.kind === "clip" || m.kind === "reel_out";
const parseTags = (s: string) =>
  s
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean);

export function Composer(props: {
  media: ComposerMedia[];
  suggestions: Suggestion[];
  initial?: { caption: string; hashtags: string[] };
  optedIn: number;
  igPostedToday: number;
  bestTime: Record<ComposeKind, string>;
  minDateTime: string;
  connected: Record<ComposeChannel, boolean>;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<ComposeKind>("photo");
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [caption, setCaption] = useState(props.initial?.caption ?? "");
  const [tagText, setTagText] = useState((props.initial?.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" "));
  const [channels, setChannels] = useState<ComposeChannel[]>(["facebook", "instagram"]);
  const [edits, setEdits] = useState<Partial<Record<ComposeChannel, string>>>({});
  const [when, setWhen] = useState<When>("now");
  const [at, setAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const hashtags = useMemo(() => parseTags(tagText), [tagText]);
  const byId = useMemo(() => new Map(props.media.map((m) => [m.id, m])), [props.media]);
  const picked = mediaIds.map((id) => byId.get(id)).filter((m): m is ComposerMedia => !!m);
  const single = kind !== "carousel";

  const captionFor = (c: ComposeChannel) => edits[c] ?? defaultCaption(c, caption, hashtags);
  const checks: Record<string, Check[]> = {};
  for (const c of channels) checks[c] = channelChecks(c, { kind, caption: captionFor(c), media: picked, igPostedToday: when === "now" ? props.igPostedToday : 0 });
  const blocked = channels.length === 0 || channels.some((c) => hasErrors(checks[c])) || (when === "schedule" && !at);

  function toggleMedia(id: string) {
    setMediaIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : single ? [id] : [...cur, id].slice(0, 10)));
  }
  function toggleChannel(c: ComposeChannel) {
    setChannels((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));
  }
  function pickKind(k: ComposeKind) {
    setKind(k);
    if (k !== "carousel") setMediaIds((cur) => cur.slice(0, 1));
    if (!channelSupports("google", k)) setChannels((cur) => cur.filter((c) => c !== "google"));
  }
  function applySuggestion(s: Suggestion) {
    setCaption(s.caption);
    setTagText(s.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" "));
    setEdits({});
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await submitCompose({
        kind,
        caption,
        hashtags,
        mediaIds,
        channels,
        captions: edits,
        when: when === "schedule" ? { mode: "schedule", at } : { mode: when },
      });
      if (!res.ok) setError(res.error);
      else router.push(`/publishing?posted=${res.postId}#post-${res.postId}`);
    });
  }

  const social = channels.filter((c) => c !== "whatsapp").length;
  const button =
    when === "now"
      ? `Post now to ${channels.length} place${channels.length === 1 ? "" : "s"}`
      : when === "best"
        ? `Post at the best time (${props.bestTime[kind]})`
        : "Schedule";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* ------------------------------------------------ write */}
      <section className="space-y-5">
        <fieldset className="card space-y-3 p-4 sm:p-5">
          <legend className="px-1 text-[15px] font-semibold tracking-[-0.01em]">1. What kind of post?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Post type">
            {COMPOSE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => pickKind(k)}
                className={`btn ${kind === k ? "btn-primary" : "btn-ghost"}`}
              >
                {KIND_NAME[k]}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">
            {kind === "carousel" ? "Pick 2 to 10, in the order they should appear." : kind === "reel" ? "Pick one video. Tall (9:16) works best." : kind === "story" ? "One photo or video. Stories disappear after 24 hours." : "Pick one photo."}
          </p>
          {props.media.length === 0 ? (
            <p className="rounded-lg bg-accent-soft p-3 text-sm text-ink-2">
              No photos or videos yet. Upload some on the <a href="/content" className="link">Content</a> page first.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Your photos and videos">
              {props.media.map((m) => {
                const i = mediaIds.indexOf(m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => toggleMedia(m.id)}
                      aria-pressed={i >= 0}
                      aria-label={`${m.label}${i >= 0 ? ", selected" : ""}`}
                      className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 ${i >= 0 ? "border-brand" : "border-transparent"}`}
                    >
                      {isVideo(m) ? (
                        <video src={`/api/media/${m.id}`} muted preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/media/${m.id}`} alt="" className="h-full w-full object-cover" />
                      )}
                      {isVideo(m) && <span className="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded bg-foreground/70 px-1 text-[10px] text-white"><Icon name="play" size={9} /> video</span>}
                      {i >= 0 && (
                        <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
                          {single ? <Icon name="check" size={12} strokeWidth={2.5} /> : i + 1}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>

        <fieldset className="card space-y-3 p-4 sm:p-5">
          <legend className="px-1 text-[15px] font-semibold tracking-[-0.01em]">2. Caption</legend>
          {props.suggestions.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-muted">Your agent&apos;s ideas (tap to use):</p>
              <div className="flex flex-wrap gap-2">
                {props.suggestions.map((s) => (
                  <button key={s.caption} type="button" onClick={() => applySuggestion(s)} className="max-w-full rounded-full border border-line-strong bg-surface px-3 py-1 text-left text-xs text-ink-2 transition-colors hover:border-brand hover:text-brand" title={s.from}>
                    <span className="line-clamp-1 inline-flex items-center gap-1"><Icon name="bulb" size={12} className="shrink-0" /> {s.caption.split("\n")[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block text-sm">
            <span className="sr-only">Caption</span>
            <textarea
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                setEdits({});
              }}
              rows={5}
              className="input w-full"
              placeholder="Naya stock aa gaya! Aaj hi aaiye…"
            />
          </label>
          <label className="block text-sm">
            Hashtags
            <input value={tagText} onChange={(e) => { setTagText(e.target.value); setEdits({}); }} className="input mt-1 w-full" placeholder="#diwali #jaipur" />
          </label>
          <p className="text-xs text-muted">Each channel gets its own version on the right (Instagram keeps the hashtags, Facebook gets a shorter one, Google drops them). You can edit any of them.</p>
        </fieldset>

        <fieldset className="card space-y-3 p-4 sm:p-5">
          <legend className="px-1 text-[15px] font-semibold tracking-[-0.01em]">3. Where should it go?</legend>
          <ul className="space-y-2">
            {COMPOSE_CHANNELS.map((c) => {
              const can = channelSupports(c, kind);
              return (
                <li key={c}>
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${channels.includes(c) ? "border-brand bg-brand-soft/50" : "border-line hover:border-line-strong"} ${can ? "" : "cursor-not-allowed opacity-50"}`}>
                    <input type="checkbox" checked={channels.includes(c)} onChange={() => toggleChannel(c)} disabled={!can} className="mt-1 accent-[var(--brand)]" aria-label={CHANNEL_NAME[c]} />
                    <span className="text-sm">
                      <b className="inline-flex items-center gap-1.5 text-foreground">
                        <Icon name={CHANNEL_ICON[c]} size={15} /> {CHANNEL_NAME[c]}
                      </b>
                      {!props.connected[c] && <span className="badge badge-outline ml-2">practice</span>}
                      <span className="block text-xs text-muted">
                        {c === "instagram" && `Goes out as a ${kind === "reel" ? "Reel" : kind === "story" ? "story" : kind === "carousel" ? "carousel" : "feed post"}.`}
                        {c === "facebook" && "Your business Page (not a personal profile)."}
                        {c === "google" && (can ? "A photo update on your Google listing." : "Google only takes single-photo posts.")}
                        {c === "whatsapp" && <>Not a Status (WhatsApp has no API for that): a broadcast message to customers who opted in. {whatsappCost(props.optedIn).text}.</>}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <fieldset className="card space-y-3 p-4 sm:p-5">
          <legend className="px-1 text-[15px] font-semibold tracking-[-0.01em]">4. When?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="When to post">
            {(
              [
                ["now", "Post now"],
                ["best", `Best time · ${props.bestTime[kind]}`],
                ["schedule", "Pick a time"],
              ] as [When, string][]
            ).map(([w, label]) => (
              <button key={w} type="button" role="radio" aria-checked={when === w} onClick={() => setWhen(w)} className={`btn ${when === w ? "btn-primary" : "btn-ghost"}`}>
                {label}
              </button>
            ))}
          </div>
          {when === "best" && <p className="text-xs text-muted">Your agent&apos;s pick: people in India scroll most 7–9 pm (stories at lunch).</p>}
          {when === "schedule" && (
            <label className="block text-sm">
              Date and time (IST)
              <input type="datetime-local" value={at} min={props.minDateTime} onChange={(e) => setAt(e.target.value)} className="input mt-1" aria-label="Date and time (IST)" />
            </label>
          )}
        </fieldset>
      </section>

      {/* ------------------------------------------------ preview */}
      <section className="space-y-4" aria-label="Preview on each channel">
        <h2 className="text-base font-semibold tracking-[-0.01em]">Preview on each channel</h2>
        {channels.length === 0 && <p className="card-quiet p-4 text-sm text-muted">Tick at least one place to post.</p>}
        {channels.map((c) => (
          <ChannelPreview
            key={c}
            channel={c}
            kind={kind}
            media={picked}
            caption={captionFor(c)}
            edited={edits[c] !== undefined}
            checks={checks[c]}
            onEdit={(v) => setEdits((e) => ({ ...e, [c]: v }))}
            onReset={() => setEdits((e) => ({ ...e, [c]: undefined }))}
          />
        ))}
        <div className="card sticky bottom-20 space-y-2 p-4 shadow-pop md:bottom-3">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button type="button" onClick={submit} disabled={blocked || pending} className="btn btn-primary btn-lg w-full">
            {pending ? "Saving…" : button}
          </button>
          <p className="text-xs text-muted">
            {social > 0 && "Each channel posts on its own: if one fails it retries by itself and you can press Retry, without re-posting the others. "}
            You wrote it, so it goes out without an approval step.
          </p>
        </div>
      </section>
    </div>
  );
}

function ChannelPreview(p: {
  channel: ComposeChannel;
  kind: ComposeKind;
  media: ComposerMedia[];
  caption: string;
  edited: boolean;
  checks: Check[];
  onEdit: (v: string) => void;
  onReset: () => void;
}) {
  const first = p.media[0];
  const tall = p.kind === "reel" || p.kind === "story";
  const aspect = tall ? "aspect-[9/16] max-h-80" : p.channel === "instagram" ? "aspect-[4/5] max-h-80" : "aspect-video";
  const limit = { instagram: 2200, facebook: 63206, google: 1500, whatsapp: 1024 }[p.channel];
  return (
    <article className="card space-y-3 p-4 sm:p-5" data-preview={p.channel}>
      <header className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-1.5 font-semibold">
          <Icon name={CHANNEL_ICON[p.channel]} size={16} className="text-subtle" /> {CHANNEL_NAME[p.channel]}
          {p.channel === "instagram" && <span className="ml-1 text-xs font-normal text-muted">· {p.kind === "reel" ? "Reel" : p.kind === "story" ? "Story" : p.kind === "carousel" ? "Carousel" : "Feed"}</span>}
        </h3>
        <span className="tabular text-xs text-muted">
          {p.caption.length.toLocaleString("en-IN")} / {limit.toLocaleString("en-IN")}
        </span>
      </header>
      <div className={`${p.channel === "whatsapp" ? "rounded-xl bg-ok-soft p-2" : ""}`}>
        <div className={`${aspect} mx-auto w-full overflow-hidden rounded-lg bg-surface-2`}>
          {first ? (
            isVideo(first) ? (
              <video src={`/api/media/${first.id}`} muted preload="metadata" className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/media/${first.id}`} alt="" className="h-full w-full object-cover" />
            )
          ) : (
            <div className="grid h-full place-items-center text-subtle"><Icon name={CHANNEL_ICON[p.channel]} size={28} /></div>
          )}
        </div>
        {p.media.length > 1 && <p className="mt-1 text-center text-xs text-muted">1 of {p.media.length} · swipe</p>}
      </div>
      <label className="block text-sm">
        <span className="text-xs text-muted">Caption for {CHANNEL_NAME[p.channel]}</span>
        <textarea value={p.caption} onChange={(e) => p.onEdit(e.target.value)} rows={4} className="input mt-1 w-full text-sm" />
      </label>
      {p.edited && (
        <button type="button" onClick={p.onReset} className="link text-xs">
          Use the suggested version again
        </button>
      )}
      <ul className="space-y-1 text-xs">
        {p.checks.map((c) => (
          <li key={c.text} className={`flex items-start gap-1.5 ${c.level === "error" ? "text-danger" : c.level === "warn" ? "text-accent" : "text-ok"}`}>
            <Icon name={c.level === "error" ? "x" : c.level === "warn" ? "alert" : "check"} size={13} className="mt-px shrink-0" />
            <span className={c.level === "warn" ? "text-ink-2" : ""}>{c.text}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}
