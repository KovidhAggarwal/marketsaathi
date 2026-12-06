import { promises as fs } from "fs";
import os from "os";
import path from "path";
import type { BrandLook, CampaignFacts } from "./brand";
import { ffmpeg, hasFfmpeg, probeVideo } from "./ffmpeg";
import { offerLine, REEL_H, REEL_W, reelEndCardPng, reelTextPng } from "./render";

// Edits the owner's REAL clips into a 9:16 Reel. No generated footage, no AI voice.
// Text overlays come only from campaign facts (offer, price, "Order on WhatsApp").

export const FADE_SEC = 0.4;
export const END_CARD_SEC = 2.5;
export const MAX_CLIPS = 6;
const TARGET_SEC = 4;

export type ReelClip = { file: string; durationSec?: number };

export type ReelPlanItem = { file: string; start: number; duration: number; outStart: number; text?: string };

/** Where each clip is trimmed and when it appears in the final Reel. Pure, for testing. */
export function planReel(clips: ReelClip[], facts: CampaignFacts): { items: ReelPlanItem[]; totalSec: number } {
  const used = clips.slice(0, MAX_CLIPS);
  const offer = offerLine(facts);
  const texts: (string | undefined)[] = used.map(() => undefined);
  texts[0] = offer;
  if (used.length >= 3 && facts.price && !offer.includes(facts.price)) texts[1] = `Sirf ${facts.price}`;
  if (used.length >= 2) texts[used.length - 1] = "Order on WhatsApp";

  let t = 0;
  const items = used.map((c, i) => {
    const dur = c.durationSec && c.durationSec > 0 ? c.durationSec : TARGET_SEC;
    const duration = Math.max(1, Math.min(TARGET_SEC, dur));
    const start = dur > duration + 1 ? Math.min(1, (dur - duration) / 2) : 0;
    const item = { file: c.file, start: round(start), duration: round(duration), outStart: round(t), text: texts[i] };
    t += duration - FADE_SEC;
    return item;
  });
  return { items, totalSec: round(t + END_CARD_SEC) };
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

export type ReelResult =
  | { ok: true; durationSec: number; width: number; height: number; sizeBytes: number }
  | { ok: false; error: string };

export async function editReel(opts: {
  clips: ReelClip[];
  output: string;
  look: BrandLook;
  facts: CampaignFacts;
}): Promise<ReelResult> {
  if (!(await hasFfmpeg())) {
    return { ok: false, error: "The video editor (ffmpeg) is not installed on this server." };
  }
  if (opts.clips.length === 0) return { ok: false, error: "No clips to edit." };

  // Fill in missing durations.
  const clips = await Promise.all(
    opts.clips.map(async (c) => (c.durationSec ? c : { ...c, durationSec: (await probeVideo(c.file)).durationSec })),
  );
  const { items, totalSec } = planReel(clips, opts.facts);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ms-reel-"));
  try {
    const endCard = path.join(tmp, "end.png");
    await fs.writeFile(endCard, await reelEndCardPng(opts.look, opts.facts));

    const args: string[] = [];
    for (const it of items) args.push("-ss", String(it.start), "-t", String(it.duration), "-i", it.file);
    args.push("-loop", "1", "-t", String(END_CARD_SEC), "-i", endCard);

    const overlays: { input: number; from: number; to: number }[] = [];
    let nextInput = items.length + 1;
    for (const [i, it] of items.entries()) {
      if (!it.text) continue;
      const file = path.join(tmp, `t${i}.png`);
      await fs.writeFile(file, await reelTextPng(opts.look, it.text, i === 0 ? "top" : "bottom"));
      args.push("-i", file);
      // First caption shows from frame 0 so the Reel's thumbnail carries the offer.
      overlays.push({ input: nextInput++, from: i === 0 ? 0 : it.outStart + 0.2, to: it.outStart + it.duration - FADE_SEC });
    }

    const norm = `scale=${REEL_W}:${REEL_H}:force_original_aspect_ratio=increase,crop=${REEL_W}:${REEL_H},setsar=1,fps=30,format=yuv420p`;
    const f: string[] = [];
    items.forEach((it, i) => f.push(`[${i}:v]setpts=PTS-STARTPTS,${norm}[v${i}]`));
    f.push(`[${items.length}:v]${norm}[v${items.length}]`);
    // Crossfade chain: clip0 -> clip1 -> ... -> end card.
    let prev = "v0";
    let offset = 0;
    for (let i = 1; i <= items.length; i++) {
      offset += items[i - 1].duration - FADE_SEC;
      const out = `x${i}`;
      f.push(`[${prev}][v${i}]xfade=transition=fade:duration=${FADE_SEC}:offset=${round(offset)}[${out}]`);
      prev = out;
    }
    overlays.forEach((o, k) => {
      const out = `o${k}`;
      f.push(`[${prev}][${o.input}:v]overlay=0:0:enable='between(t,${round(o.from)},${round(o.to)})'[${out}]`);
      prev = out;
    });
    f.push(`[${prev}]format=yuv420p[out]`);

    args.push(
      "-filter_complex", f.join(";"),
      "-map", "[out]",
      "-an",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "23",
      "-r", "30",
      "-t", String(totalSec),
      "-movflags", "+faststart",
      opts.output,
    );
    const r = await ffmpeg(args, 300_000);
    if (r.code !== 0) {
      await fs.rm(opts.output, { force: true });
      return { ok: false, error: `Video editing failed: ${r.stderr.trim().split("\n").slice(-3).join(" ")}` };
    }
    const info = await probeVideo(opts.output);
    const stat = await fs.stat(opts.output);
    return {
      ok: true,
      durationSec: info.durationSec ?? totalSec,
      width: info.width ?? REEL_W,
      height: info.height ?? REEL_H,
      sizeBytes: stat.size,
    };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
