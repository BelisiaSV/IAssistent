/** Media types of the bank by extension (the bucket accepts these types). */
export const BANK_MEDIA_EXTENSIONS: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

export const extensionOf = (name: string) => (name.includes(".") ? (name.split(".").pop()?.toLowerCase() ?? "") : "");
const baseName = (path: string) => path.replace(/\\/g, "/").split("/").pop() ?? path;

/** The code of a drawing or video is its file name without extension (as in the backup). */
export const mediaKeyOf = (name: string) => baseName(name).replace(/\.[^.]+$/, "");

/** A code may hold any text of up to 120 characters, but no slashes or control characters. */
export function isMediaKey(key: string): boolean {
  // eslint-disable-next-line no-control-regex
  return key.length > 0 && key.length <= 120 && !/[\u0000-\u001f/\\]/.test(key);
}

/** FNV-1a: a short, stable fingerprint of a code. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * The file name in storage for a code: the code itself when it only has
 * letters, digits, - and _; otherwise a safe version plus a fingerprint, so
 * codes with spaces, dots or accents (e.g. "Rondo 4v2") still get a file.
 */
export function mediaStorageName(key: string): string {
  if (/^[A-Za-z0-9_-]{1,120}$/.test(key)) return key;
  const safe =
    key
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "beeld";
  return `${safe}-${fingerprint(key)}`;
}

/** Whether a stored file is a video or an image, from its path (signed URLs included); else the given kind. */
export function mediaKindOf(pathOrUrl: string, fallback: string | null): string | null {
  let path = pathOrUrl;
  try {
    path = new URL(pathOrUrl).pathname;
  } catch {
    // a plain path
  }
  const type = BANK_MEDIA_EXTENSIONS[extensionOf(path)];
  return type ? (type.startsWith("video/") ? "video" : "image") : fallback;
}
