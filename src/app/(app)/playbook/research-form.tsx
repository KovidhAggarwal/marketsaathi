"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { researchPlaybook } from "@/app/actions";

export function ResearchForm({
  defaultCategory,
  cost,
  mode,
  live,
}: {
  defaultCategory: string;
  cost: number;
  mode: "mock" | "live";
  /** true when the category on screen already has a live-researched playbook. */
  live: boolean;
}) {
  const [category, setCategory] = useState(defaultCategory);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const same = category.trim().toLowerCase() === defaultCategory.trim().toLowerCase();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await researchPlaybook(category);
          if (res.ok) {
            if (res.message) setMsg({ ok: true, text: res.message });
            router.push(`/playbook?c=${encodeURIComponent(category.trim())}`);
            router.refresh();
          } else setMsg({ ok: false, text: res.error });
        });
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="input sm:flex-1"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Your category, e.g. pickles, sarees, cakes, soaps"
          aria-label="Category"
        />
        <button className="btn btn-primary justify-center whitespace-nowrap" disabled={pending || (live && same)}>
          {pending
            ? mode === "live"
              ? "Searching the web…"
              : "Finding stories…"
            : mode === "live"
              ? live && same
                ? "Already researched"
                : "🔎 Research with web search"
              : "Find growth stories"}
          {!pending && mode === "live" && !(live && same) && (
            <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs">🪙 {cost}</span>
          )}
        </button>
      </div>
      <p className="text-xs text-muted">
        {mode === "live"
          ? "Live research searches the web and links every source. Free if anyone already researched this category."
          : "Free curated library. Switch on live AI to research any category with web search and sources."}
      </p>
      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-red-700"}`}>{msg.text}</p>}
    </form>
  );
}
