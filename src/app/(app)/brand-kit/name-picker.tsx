"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { chooseName } from "@/app/actions";
import type { BrandKit } from "@/lib/schemas";

export function NamePicker({ ideas, chosen }: { ideas: BrandKit["nameIdeas"]; chosen: string | null }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ideas.map((n) => {
        const active = n.name === chosen;
        return (
          <button
            key={n.name}
            disabled={pending}
            onClick={() =>
              start(async () => {
                await chooseName(n.name);
                router.refresh();
              })
            }
            className={`rounded-xl border p-4 text-left transition ${
              active ? "border-brand bg-brand-soft ring-2 ring-brand" : "border-line hover:bg-brand-soft/50"
            }`}
          >
            <p className="font-display text-lg font-bold">{n.name}</p>
            <p className="text-sm italic text-brand">&ldquo;{n.tagline}&rdquo;</p>
            <p className="mt-2 text-xs text-muted">{n.why}</p>
            {active && <p className="mt-2 text-xs font-semibold text-brand">✓ Selected</p>}
          </button>
        );
      })}
    </div>
  );
}
