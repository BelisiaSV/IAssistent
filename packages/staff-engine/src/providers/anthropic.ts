import Anthropic from "@anthropic-ai/sdk";
import { transformJSONSchema } from "@anthropic-ai/sdk/lib/transform-json-schema";

import { SHARED_TEXT_FILES } from "../layout";
import { renderTemplate, sharedText } from "../prompt";
import { StaffGenerationError, type StaffModelProvider } from "./types";

export const DEFAULT_MODEL = "claude-opus-5-5";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * The schema as structured outputs accepts it: without `$schema`/`$id`/`title`,
 * and with the constraints the API does not support (minimum, maximum,
 * minLength, maxLength, most array limits, unknown formats) moved into the
 * description by the SDK. The full schema is still enforced afterwards by
 * `validateOutput`.
 */
export function forStructuredOutput(schema: Record<string, unknown>): Record<string, unknown> {
  return transformJSONSchema(withoutMeta(schema));
}

function withoutMeta(schema: Record<string, unknown>): Record<string, unknown> {
  const { $schema: _schema, $id: _id, title: _title, ...rest } = schema;
  return rest;
}

/**
 * Structured outputs compiles the schema into a grammar; for a large schema
 * (the staff meeting overview with a whole week plan) the API refuses that.
 */
function grammarTooLarge(error: unknown): boolean {
  return error instanceof Anthropic.BadRequestError && /grammar is too large|schema is too complex/i.test(error.message);
}

/** The JSON object in an answer without structured outputs (tolerates a code fence around it). */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("no JSON object");
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

/** Schemas the API refused as too large in this process: ask them as text right away. */
const tooLargeForGrammar = new WeakSet<object>();

/**
 * Claude via the Anthropic API. Server-side only (needs ANTHROPIC_API_KEY).
 * The answer is constrained to the role's output-schema.json (structured
 * outputs); refusals fall back to Anthropic's recommended model.
 */
export function anthropicProvider(options: {
  client?: Anthropic;
  model?: string;
  effort?: Effort;
  maxTokens?: number;
} = {}): StaffModelProvider {
  const client = options.client ?? new Anthropic();
  const model = options.model ?? DEFAULT_MODEL;

  return {
    id: "anthropic",
    async generate({ staff, outputSchema, system, user }) {
      const request = (constrained: boolean) => {
        const content = constrained
          ? user
          : `${user}\n\n${renderTemplate(sharedText(staff, SHARED_TEXT_FILES.outputFormatTemplate), {
              schema: JSON.stringify(withoutMeta(outputSchema), null, 2),
            })}`;
        return client.beta.messages
          .stream({
            model,
            max_tokens: options.maxTokens ?? 64000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: {
              effort: options.effort ?? "high",
              ...(constrained ? { format: { type: "json_schema", schema: forStructuredOutput(outputSchema) } } : {}),
            },
            system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
            messages: [{ role: "user", content }],
          })
          .finalMessage();
      };

      let message: Anthropic.Beta.BetaMessage;
      let constrained = !tooLargeForGrammar.has(outputSchema);
      try {
        try {
          message = await request(constrained);
        } catch (error) {
          if (!constrained || !grammarTooLarge(error)) throw error;
          tooLargeForGrammar.add(outputSchema);
          constrained = false;
          message = await request(false);
        }
      } catch (error) {
        if (error instanceof Anthropic.APIError) {
          throw new StaffGenerationError("provider_error", `Anthropic API ${error.status ?? ""}: ${error.message}`);
        }
        throw error;
      }

      if (message.stop_reason === "refusal") {
        throw new StaffGenerationError("refusal", "the model declined the request");
      }
      if (message.stop_reason === "max_tokens") {
        throw new StaffGenerationError("max_tokens", "the answer was cut off (max_tokens)");
      }

      const text = message.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("");
      let output: unknown;
      try {
        output = constrained ? JSON.parse(text) : extractJson(text);
      } catch {
        throw new StaffGenerationError("invalid_output", "the answer is not valid JSON");
      }
      return {
        output,
        provider: "anthropic",
        model: message.model,
        usage: { ...message.usage } as Record<string, unknown>,
      };
    },
  };
}
