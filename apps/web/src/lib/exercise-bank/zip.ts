import JSZip from "jszip";

import { BANK_TEXT_MAX, parseBankText } from "./import";
import { BANK_MEDIA_EXTENSIONS, extensionOf, mediaKeyOf } from "./media";

export { BANK_MEDIA_EXTENSIONS, mediaKeyOf } from "./media";

const baseName = (path: string) => path.replace(/\\/g, "/").split("/").pop() ?? path;

/**
 * Reads an export of the exercise database as a zip: the backup (the first
 * JSON file that is a valid backup) and every drawing or video in it, in any
 * folder. Hidden files (e.g. __MACOSX) are skipped.
 */
export async function readBankZip(file: Blob): Promise<{ text: string | null; media: { path: string; file: File }[] }> {
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter((e) => !e.dir && !baseName(e.name).startsWith(".") && !e.name.includes("__MACOSX/"));
  let text: string | null = null;
  for (const entry of entries.filter((e) => extensionOf(e.name) === "json")) {
    const content = await entry.async("string");
    if (content.length <= BANK_TEXT_MAX && parseBankText(content)) {
      text = content;
      break;
    }
  }
  const media: { path: string; file: File }[] = [];
  for (const entry of entries) {
    const type = BANK_MEDIA_EXTENSIONS[extensionOf(entry.name)];
    if (!type) continue;
    media.push({ path: entry.name, file: new File([await entry.async("blob")], baseName(entry.name), { type }) });
  }
  return { text, media };
}

/**
 * The files to upload for the exercises of a backup, each with the code of
 * its picture. A file is found by the path in the backup (`media_bestand`,
 * e.g. media/OEF-007.mp4, also in a deeper folder or with backslashes), else
 * by its name without extension (the path's name, the code or the exercise
 * number, e.g. OEF-007.mp4). Upper and lower
 * case do not matter. `missing` lists the exercises with a picture in the
 * backup whose file is not in the zip.
 */
export function bankMediaFiles(
  exercises: readonly { number?: string; media_key: string | null; media_file?: string | null }[],
  media: readonly { path: string; file: File }[],
): { files: { key: string; file: File }[]; missing: string[] } {
  const clean = (p: string) => p.replace(/\\/g, "/").replace(/^\.?\//, "").toLowerCase();
  const stem = (p: string) => mediaKeyOf(p).toLowerCase();
  const byPath = new Map(media.map((m) => [clean(m.path), m.file]));
  const byStem = new Map<string, File>();
  for (const m of media) if (!byStem.has(stem(m.path))) byStem.set(stem(m.path), m.file);
  const files = new Map<string, File>();
  const missing: string[] = [];
  for (const x of exercises) {
    if (!x.media_key) continue;
    if (files.has(x.media_key)) continue;
    const wanted = x.media_file ? clean(x.media_file) : null;
    const found =
      (wanted && (byPath.get(wanted) ?? [...byPath.entries()].find(([p]) => p.endsWith(`/${wanted}`))?.[1] ?? byStem.get(stem(wanted)))) ||
      byStem.get(x.media_key.toLowerCase()) ||
      (x.number ? byStem.get(x.number.toLowerCase()) : undefined);
    if (!found) {
      missing.push(x.number ?? x.media_key);
      continue;
    }
    files.set(x.media_key, found);
  }
  return { files: [...files.entries()].map(([key, file]) => ({ key, file })), missing };
}
