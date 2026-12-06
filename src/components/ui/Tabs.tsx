import Link from "next/link";
import { cx } from "./cx";

/** Link tabs (server-friendly). Pass `active` on the current one. Scrolls sideways on small phones. */
export function Tabs({
  items,
  className,
}: {
  items: { href: string; label: string; active?: boolean; count?: number }[];
  className?: string;
}) {
  return (
    <nav className={cx("no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <div className="inline-flex gap-1 rounded-xl bg-surface-2 p-1">
        {items.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.active ? "page" : undefined}
            className={cx(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              t.active ? "bg-surface text-foreground shadow-xs ring-1 ring-line" : "text-muted hover:text-foreground",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cx("tabular rounded-full px-1.5 text-xs", t.active ? "bg-brand-soft text-brand" : "bg-surface text-muted")}>
                {t.count}
              </span>
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}
