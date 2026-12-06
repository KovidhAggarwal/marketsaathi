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
        {pending && (
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80" />
        )}
        {pending ? pendingText : children}
        {!pending && cost !== undefined && (
          <span
            className={`tabular rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
              variant === "primary" ? "bg-white/20" : "bg-surface-2 text-muted"
            }`}
          >
            {cost === 0 ? "free" : `${cost} credits`}
          </span>
        )}
      </button>
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>
      )}
    </div>
  );
}
