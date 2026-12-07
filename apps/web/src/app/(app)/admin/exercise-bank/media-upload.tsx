"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { messages } from "@/lib/messages";
import { mediaKeyOf } from "@/lib/exercise-bank/media";
import { createBrowserSupabase } from "@/lib/supabase/browser";

import { uploadBankMediaFile } from "./upload-media";

const m = messages.exerciseBank.admin;

type Row = { name: string; state: "waiting" | "busy" | "done" | "error"; note: string };

/**
 * Uploads drawings and videos of the bank: each file goes straight to storage
 * (signed upload URL) and is linked to the exercises with that code.
 */
export function MediaUpload({
  keys,
  numbers,
  missing,
}: {
  keys: string[];
  /** Exercise number → code of its picture: a file may also be named after the exercise (OEF-007.mp4). */
  numbers: Record<string, string>;
  missing: number;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  // The code of a file is its name without extension; upper and lower case do not matter.
  const known = new Map(keys.map((k) => [k.toLowerCase(), k]));
  const byNumber = new Map(Object.entries(numbers).map(([n, k]) => [n.toLowerCase(), k]));
  const keyOf = (name: string) => {
    const stem = mediaKeyOf(name).trim().toLowerCase();
    return known.get(stem) ?? byNumber.get(stem);
  };

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    const initial: Row[] = list.map((f) => ({
      name: f.name,
      state: keyOf(f.name) ? "waiting" : "error",
      note: keyOf(f.name) ? "" : m.mediaUnknown,
    }));
    setRows(initial);
    setBusy(true);
    const set = (i: number, row: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...row } : r)));
    const supabase = createBrowserSupabase();
    // One at a time: videos are large.
    for (const [i, file] of list.entries()) {
      if (initial[i]!.state === "error") continue;
      set(i, { state: "busy", note: m.mediaUploading });
      const saved = await uploadBankMediaFile(supabase, file, keyOf(file.name)!);
      set(i, "error" in saved ? { state: "error", note: saved.error } : { state: "done", note: m.mediaDone(saved.linked) });
    }
    setBusy(false);
    router.refresh();
  }

  const done = rows.filter((r) => r.state === "done").length;
  const failed = rows.filter((r) => r.state === "error").length;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold">{m.mediaTitle}</h2>
        <p className="text-sm text-slate-600">{m.mediaIntro(missing, keys.length)}</p>
      </div>
      <label
        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark ${busy ? "pointer-events-none opacity-50" : ""}`}
      >
        {m.mediaChoose}
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.m4v,.mov"
          className="sr-only"
          disabled={busy}
          onChange={(event) => upload(event.target.files)}
        />
      </label>
      {rows.length > 0 && (
        <>
          {!busy && <p className="text-sm">{m.mediaSummary(done, failed)}</p>}
          <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
            {rows.map((r, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-4 shrink-0">{r.state === "done" ? "✓" : r.state === "error" ? "✗" : r.state === "busy" ? "…" : ""}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{r.name}</span>
                <span className={`text-xs ${r.state === "error" ? "text-red-700" : "text-slate-500"}`}>{r.note}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
