import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

/** Small label, big number, quiet sub-line. Numbers use tabular figures so columns line up. */
export function StatTile({
  label,
  value,
  sub,
  icon,
  tone = "neutral",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  icon?: IconName;
  tone?: "neutral" | "brand" | "ok" | "warn";
  className?: string;
}) {
  const iconCls = {
    neutral: "bg-surface-2 text-ink-2",
    brand: "bg-brand-soft text-brand",
    ok: "bg-ok-soft text-ok",
    warn: "bg-accent-soft text-accent",
  }[tone];
  return (
    <div className={cx("card p-4 sm:p-5", className)}>
      <div className="flex items-center gap-2">
        {icon && (
          <span className={cx("flex h-7 w-7 items-center justify-center rounded-lg", iconCls)}>
            <Icon name={icon} size={15} />
          </span>
        )}
        <p className="text-[13px] font-medium text-muted">{label}</p>
      </div>
      <p className="tabular mt-3 font-display text-[1.75rem] font-semibold leading-none text-foreground">{value}</p>
      {sub && <p className="mt-2 text-xs text-muted">{sub}</p>}
    </div>
  );
}
