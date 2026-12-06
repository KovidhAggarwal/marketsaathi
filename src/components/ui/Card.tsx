import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

/** White surface with hairline border. `tone="quiet"` is a sunken grey panel for secondary info. */
export function Card({
  tone = "default",
  pad = true,
  interactive = false,
  className,
  ...rest
}: { tone?: "default" | "quiet" | "highlight"; pad?: boolean; interactive?: boolean } & ComponentProps<"div">) {
  return (
    <div
      className={cx(
        tone === "quiet" ? "card-quiet" : "card",
        tone === "highlight" && "ring-1 ring-brand/25 border-brand/30",
        interactive && "card-hover",
        pad && "p-5 sm:p-6",
        className,
      )}
      {...rest}
    />
  );
}

/** Title row inside a card: title + optional description on the left, actions on the right. */
export function CardHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
