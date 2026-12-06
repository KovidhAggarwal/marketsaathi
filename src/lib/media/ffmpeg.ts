import { spawn } from "child_process";

// Thin wrappers around system ffmpeg/ffprobe. Everything degrades gracefully when they are missing.

const FFMPEG = () => process.env.FFMPEG_PATH || "ffmpeg";
const FFPROBE = () => process.env.FFPROBE_PATH || "ffprobe";

export type RunResult = { code: number; stdout: string; stderr: string };

export function run(cmd: string, args: string[], timeoutMs = 180_000): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(cmd, args, { windowsHide: true });
    } catch (err) {
      reject(err);
      return;
    }
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => {
      stderr += d;
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

let ffmpegOk: Promise<boolean> | null = null;

/** Is ffmpeg + ffprobe installed? Cached per process. */
export function hasFfmpeg(): Promise<boolean> {
  ffmpegOk ??= Promise.all([run(FFMPEG(), ["-version"], 10_000), run(FFPROBE(), ["-version"], 10_000)])
    .then(([a, b]) => a.code === 0 && b.code === 0)
    .catch(() => false);
  return ffmpegOk;
}

export function ffmpeg(args: string[], timeoutMs?: number) {
  return run(FFMPEG(), ["-hide_banner", "-loglevel", "error", "-y", ...args], timeoutMs);
}

export type VideoInfo = { durationSec?: number; width?: number; height?: number };

/** Duration and size of a video via ffprobe. Returns {} if ffprobe is missing or fails. */
export async function probeVideo(file: string): Promise<VideoInfo> {
  try {
    const r = await run(
      FFPROBE(),
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file],
      20_000,
    );
    if (r.code !== 0) return {};
    const j = JSON.parse(r.stdout) as {
      streams?: { width?: number; height?: number }[];
      format?: { duration?: string };
    };
    const width = j.streams?.[0]?.width;
    if (!width) return {}; // no video stream
    let d = Number(j.format?.duration);
    // Browser-recorded WebM often has no duration header: decode once to measure it.
    if (!Number.isFinite(d)) d = (await decodeDuration(file)) ?? NaN;
    return {
      durationSec: Number.isFinite(d) ? Math.round(d * 100) / 100 : undefined,
      width,
      height: j.streams?.[0]?.height,
    };
  } catch {
    return {};
  }
}

async function decodeDuration(file: string): Promise<number | undefined> {
  const r = await run(FFMPEG(), ["-hide_banner", "-nostdin", "-i", file, "-map", "0:v:0", "-f", "null", "-"], 60_000);
  const times = [...r.stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  const last = times.at(-1);
  if (!last) return undefined;
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}
