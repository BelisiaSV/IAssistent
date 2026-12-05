import { describe, expect, it } from "vitest";

import { isMediaKey, mediaKeyOf, mediaKindOf, mediaStorageName } from "./media";

describe("bank media", () => {
  it("keeps simple codes and makes other codes safe for storage", () => {
    expect(mediaStorageName("OEF-007")).toBe("OEF-007");
    const name = mediaStorageName("Rondo 4v2 – élan.v2");
    expect(name).toMatch(/^Rondo-4v2-elan-v2-[0-9a-f]{8}$/);
    expect(mediaStorageName("Rondo 4v2 – élan.v2")).toBe(name);
    expect(mediaStorageName("Rondo 4v2 – élan.v3")).not.toBe(name);
    expect(mediaStorageName("???")).toMatch(/^beeld-[0-9a-f]{8}$/);
  });

  it("accepts codes without slashes or control characters", () => {
    expect(isMediaKey("Rondo 4v2")).toBe(true);
    expect(isMediaKey("")).toBe(false);
    expect(isMediaKey("a/b")).toBe(false);
    expect(isMediaKey("x".repeat(121))).toBe(false);
    expect(mediaKeyOf("media\\OEF-007.mp4")).toBe("OEF-007");
  });

  it("tells a video from an image by the extension, also in a signed URL", () => {
    expect(mediaKindOf("https://x.supabase.co/storage/v1/object/sign/bank-media/OEF-1.mp4?token=a", "image")).toBe("video");
    expect(mediaKindOf("OEF-1.png", "video")).toBe("image");
    expect(mediaKindOf("OEF-1.m4v", null)).toBe("video");
    expect(mediaKindOf("OEF-1", "video")).toBe("video");
  });
});
