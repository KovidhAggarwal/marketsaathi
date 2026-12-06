import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

/** One sidebar link. Active = white pill with a hairline ring; idle = muted text. */
export function SidebarItem({
  href,
  icon,
  label,
  active,
  count,
}: {
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
  count?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13.5px] transition-colors",
        active
          ? "bg-surface font-semibold text-foreground shadow-xs ring-1 ring-line"
          : "font-medium text-ink-2/85 hover:bg-surface-2 hover:text-foreground",
      )}
    >
      <Icon
        name={icon}
        size={17}
        className={cx("shrink-0", active ? "text-brand" : "text-subtle group-hover:text-ink-2")}
      />
      <span className="flex-1 truncate">{label}</span>
      {!!count && (
        <span className="tabular rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-[18px] text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

/** Desktop sidebar frame: brand at top, scrolling middle, pinned footer. */
export function SidebarFrame({ top, children, footer }: { top: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-background md:flex">
      <div className="px-5 pb-4 pt-5">{top}</div>
      <div className="no-scrollbar flex-1 overflow-y-auto pb-4">{children}</div>
      {footer && <div className="border-t border-line p-3">{footer}</div>}
    </aside>
  );
}
