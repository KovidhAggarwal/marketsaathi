"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Shared navigation. Module sessions must NOT edit this file; every page is already listed.
const GROUPS = [
  {
    title: "Autopilot",
    links: [
      { href: "/autopilot", label: "Live Feed", icon: "🟢" },
      { href: "/approvals", label: "Approvals", icon: "✋" },
      { href: "/content", label: "Content Studio", icon: "📸" },
      { href: "/publishing", label: "Posts & Ads", icon: "📢" },
      { href: "/customers", label: "Customers", icon: "💬" },
      { href: "/local-seo", label: "Google & Local", icon: "📍" },
      { href: "/insights", label: "Trends & Ideas", icon: "📰" },
      { href: "/reports", label: "Reports", icon: "📊" },
      { href: "/connections", label: "Connections", icon: "🔌" },
      { href: "/settings", label: "Agent Settings", icon: "⚙️" },
    ],
  },
  {
    title: "Your brand",
    links: [
      { href: "/dashboard", label: "Brand Profile", icon: "🏠" },
      { href: "/brand-kit", label: "Brand Kit", icon: "🎨" },
      { href: "/playbook", label: "Brand Playbooks", icon: "📚" },
      { href: "/school", label: "Marketing School", icon: "🎓" },
      { href: "/calendar", label: "Content Calendar", icon: "🗓️" },
      { href: "/guides", label: "Setup Guides", icon: "📱" },
      { href: "/credits", label: "Credits & Plan", icon: "🪙" },
    ],
  },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:px-3">
      {GROUPS.map((g) => (
        <div key={g.title} className="flex gap-1 md:mb-3 md:flex-col">
          <p className="hidden px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted md:block">
            {g.title}
          </p>
          {g.links.map((l) => {
            const active = path === l.href || path.startsWith(l.href + "/");
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
                  active ? "bg-brand-soft font-semibold text-brand" : "text-foreground hover:bg-brand-soft/60"
                }`}
              >
                <span className="mr-2">{l.icon}</span>
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
