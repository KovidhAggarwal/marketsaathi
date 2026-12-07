"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { SidebarItem } from "@/components/ui/Sidebar";
import { cx } from "@/components/ui/cx";

// Shared navigation. Module sessions must NOT edit this file; every page is already listed.
const GROUPS: { title: string; links: { href: string; label: string; icon: IconName }[] }[] = [
  {
    title: "Autopilot",
    links: [
      { href: "/autopilot", label: "Live Feed", icon: "pulse" },
      { href: "/approvals", label: "Approvals", icon: "checkCircle" },
      { href: "/content", label: "Content Studio", icon: "camera" },
      { href: "/publishing", label: "Posts & Ads", icon: "megaphone" },
      { href: "/customers", label: "Customers", icon: "chat" },
      { href: "/local-seo", label: "Google & Local", icon: "pin" },
      { href: "/insights", label: "Trends & Ideas", icon: "trend" },
      { href: "/reports", label: "Reports", icon: "chart" },
      { href: "/connections", label: "Connections", icon: "plug" },
      { href: "/settings", label: "Agent Settings", icon: "sliders" },
    ],
  },
  {
    title: "Your brand",
    links: [
      { href: "/dashboard", label: "Brand Profile", icon: "home" },
      { href: "/brand-kit", label: "Brand Kit", icon: "palette" },
      { href: "/playbook", label: "Brand Playbooks", icon: "book" },
      { href: "/school", label: "Marketing School", icon: "school" },
      { href: "/calendar", label: "Content Calendar", icon: "calendar" },
      { href: "/guides", label: "Setup Guides", icon: "phone" },
      { href: "/credits", label: "Credits & Plan", icon: "coin" },
    ],
  },
];

// The five places owners open most; everything else lives under "More" on phones.
const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: "/autopilot", label: "Feed", icon: "pulse" },
  { href: "/approvals", label: "Approvals", icon: "checkCircle" },
  { href: "/content", label: "Studio", icon: "camera" },
  { href: "/reports", label: "Reports", icon: "chart" },
];

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

/** Desktop sidebar list. `pending` shows a count next to Approvals. */
export function NavLinks({ pending = 0 }: { pending?: number }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-5 px-3" aria-label="Main">
      {GROUPS.map((g) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{g.title}</p>
          {g.links.map((l) => (
            <SidebarItem
              key={l.href}
              href={l.href}
              icon={l.icon}
              label={l.label}
              active={isActive(path, l.href)}
              count={l.href === "/approvals" ? pending : undefined}
            />
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Phone navigation: fixed bottom tab bar + a "More" sheet with every page. */
export function MobileNav({ pending = 0, footer }: { pending?: number; footer?: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const inTabs = TABS.some((t) => isActive(path, t.href));

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map((t) => {
            const active = isActive(path, t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium",
                  active ? "text-brand" : "text-muted",
                )}
              >
                <span className="relative">
                  <Icon name={t.icon} size={22} strokeWidth={active ? 2 : 1.75} />
                  {t.href === "/approvals" && pending > 0 && (
                    <span className="tabular absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-surface">
                      {pending > 99 ? "99+" : pending}
                    </span>
                  )}
                </span>
                {t.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            className={cx(
              "flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium",
              !inTabs ? "text-brand" : "text-muted",
            )}
          >
            <Icon name="grid" size={22} strokeWidth={!inTabs ? 2 : 1.75} />
            More
          </button>
        </div>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="All pages">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-foreground/30 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div className="rise absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-surface pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-pop">
            <div className="sticky top-0 flex items-center justify-between bg-surface px-5 pb-2 pt-4">
              <span className="mx-auto h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="absolute right-3 top-3 rounded-full p-2 text-muted hover:bg-surface-2"
                aria-label="Close"
              >
                <Icon name="x" size={18} />
              </button>
            </div>
            {GROUPS.map((g) => (
              <div key={g.title} className="px-4 pb-3">
                <p className="px-1 pb-2 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{g.title}</p>
                <div className="grid grid-cols-3 gap-2">
                  {g.links.map((l) => {
                    const active = isActive(path, l.href);
                    return (
                      <Link
                        key={l.href}
                        href={l.href}
                        className={cx(
                          "flex flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center text-xs font-medium leading-tight",
                          active ? "bg-brand-soft text-brand" : "bg-surface-2 text-ink-2",
                        )}
                      >
                        <Icon name={l.icon} size={20} />
                        {l.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            {footer && <div className="mx-4 mt-1 border-t border-line pt-3">{footer}</div>}
          </div>
        </div>
      )}
    </>
  );
}
