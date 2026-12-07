"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { handMoveToAgent } from "./actions";
import { Icon } from "@/components/ui/Icon";

export function CopyMoveButton({ category, brand, index }: { category: string; brand: string; index: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (msg?.ok) {
    return (
      <p className="flex flex-wrap items-center gap-1 text-xs font-medium text-ok">
        <Icon name="check" size={13} /> {msg.text.replace(" Pick a campaign on the Approvals page.", "")}{" "}
        <Link href="/approvals" className="link inline-flex items-center gap-0.5">
          Open Approvals <Icon name="arrowRight" size={12} />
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
        className="btn btn-primary btn-sm"
      >
        {pending ? "Sending…" : (
          <>
            <Icon name="bolt" size={14} /> Hand to my agent
          </>
        )}
      </button>
      {msg && !msg.ok && <p className="text-xs text-danger">{msg.text}</p>}
    </div>
  );
}
