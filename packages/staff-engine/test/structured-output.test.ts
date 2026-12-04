import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";

import { loadStaff } from "../src/index";
import { anthropicProvider, forStructuredOutput, parseEffort } from "../src/providers/anthropic";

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

describe("anthropicProvider with a schema too large for structured outputs", () => {
  it("asks the schema as text and parses the JSON answer", async () => {
    const staff = await loadStaff(STAFF_DIR);
    const role = staff.roles[0]!;
    const calls: Array<{ output_config: Record<string, unknown>; messages: Array<{ content: string }> }> = [];
    const answer = { antwoord: "ok" };
    const client = {
      beta: {
        messages: {
          stream(params: (typeof calls)[number]) {
            calls.push(params);
            return {
              async finalMessage() {
                if (params.output_config.format) {
                  throw new Anthropic.BadRequestError(
                    400,
                    {
                      type: "error",
                      error: { type: "invalid_request_error", message: "The compiled grammar is too large, which would cause performance issues." },
                    },
                    undefined,
                    new Headers(),
                  );
                }
                return {
                  model: "test",
                  stop_reason: "end_turn",
                  usage: {},
                  content: [{ type: "text", text: "```json\n" + JSON.stringify(answer) + "\n```" }],
                };
              },
            };
          },
        },
      },
    } as unknown as Anthropic;
    const provider = anthropicProvider({ client });
    const outputSchema = { type: "object", properties: { antwoord: { type: "string", maxLength: 10 } }, required: ["antwoord"] };
    const request = { staff, role, task: "gesprek", outputSchema, system: "s", user: "vraag", context: {} as never };

    const first = await provider.generate(request);
    expect(first.output).toEqual(answer);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.output_config.format).toBeUndefined();
    expect(calls[1]!.messages[0]!.content).toContain('"maxLength": 10');

    // The same schema goes straight to the text form afterwards.
    await provider.generate(request);
    expect(calls).toHaveLength(3);
    expect(calls[2]!.output_config.format).toBeUndefined();
  });
});

describe("anthropicProvider with an answer that breaks the schema", () => {
  it("asks the role once to repair it, with the previous answer and the errors", async () => {
    const staff = await loadStaff(STAFF_DIR);
    const role = staff.roles[0]!;
    const calls: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
    const answers = [{ antwoord: "veel te lange tekst" }, { antwoord: "kort" }];
    const client = {
      beta: {
        messages: {
          stream(params: (typeof calls)[number]) {
            calls.push(params);
            const answer = answers[calls.length - 1];
            return {
              async finalMessage() {
                return { model: "test", stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: JSON.stringify(answer) }] };
              },
            };
          },
        },
      },
    } as unknown as Anthropic;
    const outputSchema = { type: "object", properties: { antwoord: { type: "string", maxLength: 10 } }, required: ["antwoord"] };
    const result = await anthropicProvider({ client }).generate({
      staff, role, task: "gesprek", outputSchema, system: "s", user: "vraag", context: {} as never,
    });

    expect(result.output).toEqual({ antwoord: "kort" });
    expect(calls).toHaveLength(2);
    const repair = calls[1]!.messages;
    expect(repair.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(String(repair[2]!.content)).toContain("/antwoord must NOT have more than 10 characters");
  });
});

describe("effort from configuration", () => {
  it("accepts the known levels and ignores anything else", () => {
    expect(parseEffort("medium")).toBe("medium");
    expect(parseEffort(undefined)).toBeUndefined();
    expect(parseEffort("snel")).toBeUndefined();
  });
});
