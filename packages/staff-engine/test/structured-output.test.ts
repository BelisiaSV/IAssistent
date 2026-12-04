import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { forStructuredOutput } from "../src/providers/anthropic";

const STAFF_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../staff");

/** Keywords the structured-outputs API rejects. */
const UNSUPPORTED = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "maxItems", "pattern"];

async function outputSchemas(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name === "output-schema.json")
    .map((entry) => path.join(entry.parentPath, entry.name));
}

function keywords(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((item) => keywords(item, found));
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      // Property names are data, not keywords.
      if (key === "properties" && value && typeof value === "object") {
        Object.values(value).forEach((item) => keywords(item, found));
        continue;
      }
      found.add(key);
      keywords(value, found);
    }
  }
  return found;
}

describe("forStructuredOutput", () => {
  it("removes constraints the API does not support from every output schema in /staff", async () => {
    const files = await outputSchemas(STAFF_DIR);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const schema = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
      const sent = keywords(forStructuredOutput(schema));
      for (const keyword of UNSUPPORTED) {
        expect(sent.has(keyword), `${path.relative(STAFF_DIR, file)}: ${keyword}`).toBe(false);
      }
      expect(sent.has("$schema")).toBe(false);
    }
  });

  it("keeps the constraint as a hint in the description", () => {
    const sent = forStructuredOutput({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: { score: { type: "integer", minimum: 1, maximum: 5 } },
      required: ["score"],
    });
    expect(sent).toEqual({
      type: "object",
      properties: { score: { type: "integer", description: "{minimum: 1, maximum: 5}" } },
      additionalProperties: false,
      required: ["score"],
    });
  });
});
