import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { bankMediaFiles, mediaKeyOf, readBankZip } from "./zip";

describe("readBankZip", () => {
  it("finds the backup and the drawings and videos in any folder", async () => {
    const zip = new JSZip();
    zip.file("readme.json", JSON.stringify({ hello: "world" }));
    zip.file("export/oefenstofbank.json", JSON.stringify([{ nummer: "OEF-001", titel: "Rondo", type: "Rondo", diagram: "abc", diagram_type: "image" }]));
    zip.file("media/abc.png", new Uint8Array([1, 2, 3]));
    zip.file("media/def.MP4", new Uint8Array([4]));
    zip.file("__MACOSX/media/._abc.png", new Uint8Array([0]));
    zip.file("notes.txt", "x");
    const result = await readBankZip(await zip.generateAsync({ type: "blob" }));
    expect(result.text).toContain("OEF-001");
    expect(result.media.map((m) => [m.file.name, m.file.type])).toEqual([
      ["abc.png", "image/png"],
      ["def.MP4", "video/mp4"],
    ]);
    expect(mediaKeyOf("media/abc.png")).toBe("abc");
  });
});

describe("bankMediaFiles", () => {
  const file = (name: string, type = "image/png") => new File([new Uint8Array([1])], name, { type });

  it("finds a picture by its path in the backup and keeps the code", () => {
    const media = [
      { path: "export/media/OEF-002.png", file: file("OEF-002.png") },
      { path: "media/OEF-004.mp4", file: file("OEF-004.mp4", "video/mp4") },
      { path: "abc.png", file: file("abc.png") },
      { path: "media/OEF-999.png", file: file("OEF-999.png") },
    ];
    const exercises = [
      { number: "OEF-002", media_key: "a9d8", media_file: "media/OEF-002.png" },
      { number: "OEF-004", media_key: "OEF-004", media_file: "media/OEF-004.mp4" },
      { number: "OEF-005", media_key: "abc", media_file: null },
      { number: "OEF-006", media_key: null, media_file: null },
    ];
    const result = bankMediaFiles(exercises, media);
    expect(result.files.map((f) => [f.key, f.file.name])).toEqual([
      ["a9d8", "OEF-002.png"],
      ["OEF-004", "OEF-004.mp4"],
      ["abc", "abc.png"],
    ]);
    expect(result.missing).toEqual([]);
  });

  it("ignores upper and lower case and backslashes, and lists the missing files", () => {
    const media = [
      { path: "Media/Rondo 4v2.PNG", file: file("Rondo 4v2.PNG") },
      { path: "media/oef-010.mp4", file: file("oef-010.mp4", "video/mp4") },
    ];
    const exercises = [
      { number: "OEF-009", media_key: "Rondo 4v2", media_file: "media\\rondo 4v2.png" },
      { number: "OEF-010", media_key: "OEF-010", media_file: null },
      { number: "OEF-011", media_key: "OEF-011", media_file: "media/OEF-011.mp4" },
    ];
    const result = bankMediaFiles(exercises, media);
    expect(result.files.map((f) => [f.key, f.file.name])).toEqual([
      ["Rondo 4v2", "Rondo 4v2.PNG"],
      ["OEF-010", "oef-010.mp4"],
    ]);
    expect(result.missing).toEqual(["OEF-011"]);
  });

  it("finds a picture named after the exercise number", () => {
    const media = [{ path: "media/OEF-039.mp4", file: file("OEF-039.mp4", "video/mp4") }];
    const exercises = [{ number: "OEF-039", media_key: "f2e9bd1f-0c1a", media_file: null }];
    const result = bankMediaFiles(exercises, media);
    expect(result.files.map((f) => [f.key, f.file.name])).toEqual([["f2e9bd1f-0c1a", "OEF-039.mp4"]]);
    expect(result.missing).toEqual([]);
  });
});
