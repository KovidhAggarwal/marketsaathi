"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleChecklist } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";

export function GuideDone({ checkKey, done }: { checkKey: string; done: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          await toggleChecklist(checkKey);
          router.refresh();
        })
      }
      className={`btn btn-sm ${done ? "btn-soft !bg-ok-soft !text-ok" : "btn-ghost"}`}
    >
      {done ? (
        <>
          <Icon name="check" size={15} /> Done
        </>
      ) : (
        "Mark as done"
      )}
    </button>
  );
}
