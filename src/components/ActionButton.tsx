"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/app/actions";

/** A button that runs a server action, shows a loading state and any error (e.g. not enough credits). */
export function ActionButton({
  action,
  children,
  pendingText = "Working…",
  cost,
  variant = "primary",
  className = "",
}: {
  action: () => Promise<ActionResult>;
  children: React.ReactNode;
  pendingText?: string;
  cost?: number;
  variant?: "primary" | "ghost";
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  return (
    <div className={className}>
      <button
        className={`btn btn-${variant}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const res = await action();
            if (res.ok) {
              if (res.message) setMsg({ ok: true, text: res.message });
              router.refresh();
            } else setMsg({ ok: false, text: res.error });
          })
        }
      >
        {pending ? pendingText : children}
        {!pending && cost !== undefined && (
          <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs">
            {cost === 0 ? "free" : `🪙 ${cost}`}
          </span>
        )}
      </button>
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-red-700"}`}>{msg.text}</p>
      )}
    </div>
  );
}
