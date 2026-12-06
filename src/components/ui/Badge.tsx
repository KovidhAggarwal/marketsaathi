import type { ReactNode } from "react";
import { cx } from "./cx";

export type Tone = "neutral" | "brand" | "ok" | "warn" | "danger" | "info" | "outline";

const TONE: Record<Tone, string> = {
  neutral: "",
  brand: "badge-brand",
  ok: "badge-ok",
  warn: "badge-warn",
  danger: "badge-danger",
  info: "badge-info",
  outline: "badge-outline",
};

const DOT: Record<Tone, string> = {
  neutral: "bg-muted",
  brand: "bg-brand",
  ok: "bg-ok",
  warn: "bg-accent",
  danger: "bg-danger",
  info: "bg-info",
  outline: "bg-subtle",
};

export function Badge({
  tone = "neutral",
  dot,
  pulse,
  children,
  className,
  title,
}: {
  tone?: Tone;
  dot?: boolean;
  pulse?: boolean;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span className={cx("badge", TONE[tone], className)} title={title}>
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && <span className={cx("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", DOT[tone])} />}
          <span className={cx("relative inline-flex h-1.5 w-1.5 rounded-full", DOT[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}
