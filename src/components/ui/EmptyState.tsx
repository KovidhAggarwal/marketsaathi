import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

/** Icon in a soft circle, a short title, one sentence, and the single next action. */
export function EmptyState({
  icon = "sparkle",
  title,
  children,
  action,
  tone = "neutral",
  className,
  bare = false,
}: {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  tone?: "neutral" | "brand" | "ok";
  className?: string;
  /** No card around it (for use inside an existing card). */
  bare?: boolean;
}) {
  const ring = { neutral: "bg-surface-2 text-ink-2", brand: "bg-brand-soft text-brand", ok: "bg-ok-soft text-ok" }[tone];
  return (
    <div className={cx(!bare && "card", "flex flex-col items-center px-6 py-10 text-center sm:py-12", className)}>
      <span className={cx("flex h-12 w-12 items-center justify-center rounded-2xl", ring)}>
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-4 text-[15px] font-semibold text-foreground">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
