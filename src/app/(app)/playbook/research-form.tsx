"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { researchPlaybook } from "@/app/actions";

export function ResearchForm({
  defaultCategory,
  cost,
  hasBook,
}: {
  defaultCategory: string;
  cost: number;
  hasBook: boolean;
}) {
  const [category, setCategory] = useState(defaultCategory);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <form
      className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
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
      <input
        className="input sm:flex-1"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        placeholder="Category, e.g. spices, pickles, candles, skincare"
        aria-label="Category"
      />
      <button className="btn btn-primary justify-center" disabled={pending}>
        {pending ? "Researching…" : hasBook && category === defaultCategory ? "Refresh view" : "Research brands"}
        {!pending && (
          <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs">
            🪙 {cost} (free if already researched)
          </span>
        )}
      </button>
      {msg && <p className={`text-sm sm:basis-full ${msg.ok ? "text-ok" : "text-red-700"}`}>{msg.text}</p>}
    </form>
  );
}
