"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/app/actions";

/** A small form bound to a server action, with inline success/error text. */
export function CrmForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  className = "",
}: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {state && (
          <span className={`text-sm ${state.ok ? "text-ok" : "text-red-700"}`}>
            {state.ok ? state.message : state.error}
          </span>
        )}
      </div>
    </form>
  );
}
