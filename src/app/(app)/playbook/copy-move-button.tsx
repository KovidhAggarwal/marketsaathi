"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { handMoveToAgent } from "./actions";

export function CopyMoveButton({ category, brand, index }: { category: string; brand: string; index: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (msg?.ok) {
    return (
      <p className="text-xs font-medium text-white">
        ✅ {msg.text.replace(" Pick a campaign on the Approvals page.", "")}{" "}
        <Link href="/approvals" className="underline underline-offset-2">
          Open Approvals →
        </Link>
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const res = await handMoveToAgent(category, brand, index);
            setMsg(res.ok ? { ok: true, text: res.message ?? "Sent to your agent." } : { ok: false, text: res.error });
          })
        }
        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-sm transition hover:bg-brand-soft disabled:opacity-60"
      >
        {pending ? "Sending…" : "⚡ Hand to my agent"}
      </button>
      {msg && !msg.ok && <p className="text-xs text-amber-100">{msg.text}</p>}
    </div>
  );
}
