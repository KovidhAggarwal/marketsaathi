"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleChecklist } from "@/app/actions";

const MANUAL = new Set(["insta", "fb", "whatsapp", "playbook"]);

export function Checklist({
  steps,
}: {
  steps: { key: string; label: string; done: boolean; href: string }[];
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <ul className="mt-4 divide-y divide-line">
      {steps.map((s) => (
        <li key={s.key} className="flex items-center gap-3 py-2.5">
          <button
            aria-label={s.done ? `Mark "${s.label}" not done` : `Mark "${s.label}" done`}
            disabled={!MANUAL.has(s.key) || pending}
            onClick={() =>
              start(async () => {
                await toggleChecklist(s.key);
                router.refresh();
              })
            }
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
              s.done ? "border-ok bg-ok text-white" : "border-line bg-white"
            } ${MANUAL.has(s.key) ? "cursor-pointer" : "cursor-default"}`}
          >
            {s.done ? "✓" : ""}
          </button>
          <span className={`flex-1 text-sm ${s.done ? "text-muted line-through" : ""}`}>{s.label}</span>
          {!s.done && (
            <Link href={s.href} className="text-sm font-medium text-brand">
              Start →
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
