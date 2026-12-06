"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleChecklist } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";

const MANUAL = new Set(["insta", "fb", "whatsapp", "playbook"]);

export function Checklist({
  steps,
}: {
  steps: { key: string; label: string; done: boolean; href: string }[];
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <ul className="divide-y divide-line">
      {steps.map((s) => (
        <li key={s.key} className="flex items-center gap-3 py-3">
          <button
            aria-label={s.done ? `Mark "${s.label}" not done` : `Mark "${s.label}" done`}
            disabled={!MANUAL.has(s.key) || pending}
            onClick={() =>
              start(async () => {
                await toggleChecklist(s.key);
                router.refresh();
              })
            }
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
              s.done ? "border-ok bg-ok text-white" : "border-line-strong bg-surface hover:border-ok"
            } ${MANUAL.has(s.key) ? "cursor-pointer" : "cursor-default"}`}
          >
            {s.done && <Icon name="check" size={13} strokeWidth={2.75} />}
          </button>
          <span className={`flex-1 text-sm ${s.done ? "text-subtle line-through decoration-line-strong" : "text-foreground"}`}>{s.label}</span>
          {!s.done && (
            <Link href={s.href} className="btn btn-plain btn-sm text-brand hover:text-brand-strong">
              Start
              <Icon name="arrowRight" size={13} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
