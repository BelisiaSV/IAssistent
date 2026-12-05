import { mediaKindOf } from "@/lib/exercise-bank/media";

/** The drawing or video of a bank exercise (signed URL), or nothing. */
export function BankMedia({ kind, url, alt, className = "" }: { kind: string | null; url: string | null; alt: string; className?: string }) {
  if (!url) return null;
  // The extension of the file decides: the kind in the backup is not always right.
  return mediaKindOf(url, kind) === "video" ? (
    <video src={url} controls preload="metadata" className={`w-full rounded-lg bg-black ${className}`} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className={`w-full rounded-lg bg-white object-contain ${className}`} />
  );
}
