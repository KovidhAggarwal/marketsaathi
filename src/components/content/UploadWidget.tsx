"use client";

import { Icon } from "@/components/ui/Icon";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { name: string; status: "uploading" | "done" | "error"; error?: string };

const BATCH = 4; // files per request, keeps each request small on mobile data

/** Mobile-friendly multi-file uploader for photos and clips. Posts to /api/media/upload. */
export function UploadWidget({ taskId, compact = false }: { taskId?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const router = useRouter();

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    const start = items.length;
    setItems((prev) => [...prev, ...files.map((f) => ({ name: f.name, status: "uploading" as const }))]);
    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH);
      const form = new FormData();
      batch.forEach((f) => form.append("files", f));
      if (taskId) form.append("taskId", taskId);
      let errors: string[] = [];
      let failedAll = false;
      try {
        const res = await fetch("/api/media/upload", { method: "POST", body: form });
        const json = (await res.json().catch(() => ({}))) as { errors?: string[]; error?: string };
        errors = json.errors ?? (json.error ? [json.error] : []);
        failedAll = !res.ok && !json.errors;
      } catch {
        failedAll = true;
        errors = ["Network problem. Please try again."];
      }
      setItems((prev) =>
        prev.map((it, idx) => {
          const j = idx - start - i;
          if (j < 0 || j >= batch.length) return it;
          const err = errors.find((e) => e.startsWith(batch[j].name)) ?? (failedAll ? errors[0] : undefined);
          return err ? { ...it, status: "error", error: err } : { ...it, status: "done" };
        }),
      );
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(Array.from(e.dataTransfer.files));
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed text-center transition-colors ${
          drag ? "border-brand bg-brand-soft" : "border-line-strong bg-surface-2/50 hover:border-brand/50 hover:bg-brand-soft/50"
        } ${compact ? "p-5" : "p-7"}`}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-brand shadow-xs ring-1 ring-line">
          {busy ? (
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Icon name="upload" size={20} />
          )}
        </span>
        <span className="mt-3 font-semibold text-foreground">
          {busy ? "Uploading…" : "Tap to add photos & clips"}
        </span>
        <span className="mt-1 text-xs text-muted">JPG, PNG, MP4 or MOV · many at once is fine</span>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/*,video/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => upload(Array.from(e.target.files ?? []))}
        />
      </label>
      {items.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {items.map((it, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className={`mt-0.5 ${it.status === "done" ? "text-ok" : it.status === "error" ? "text-danger" : "text-muted"}`}>
                <Icon name={it.status === "uploading" ? "clock" : it.status === "done" ? "checkCircle" : "alert"} size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{it.name}</span>
                {it.error && <span className="block text-xs text-danger">{it.error}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
