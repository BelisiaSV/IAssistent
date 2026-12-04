import Anthropic from "@anthropic-ai/sdk";
import { transformJSONSchema } from "@anthropic-ai/sdk/lib/transform-json-schema";

import { SHARED_TEXT_FILES } from "../layout";
import { validateOutput } from "../output";
import { renderTemplate, sharedText } from "../prompt";
import { StaffGenerationError, type StaffModelProvider } from "./types";

export const DEFAULT_MODEL = "claude-opus-5-5";

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

/** An effort level from configuration (e.g. STAFF_AI_EFFORT), or undefined when unset or unknown. */
export function parseEffort(value: string | undefined): Effort | undefined {
  return (EFFORTS as readonly string[]).includes(value ?? "") ? (value as Effort) : undefined;
}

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

async function call(send: () => Promise<Anthropic.Beta.BetaMessage>): Promise<Anthropic.Beta.BetaMessage> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      throw new StaffGenerationError("provider_error", `Anthropic API ${error.status ?? ""}: ${error.message}`);
    }
    throw error;
  }
}

/** The JSON answer of a message, or a StaffGenerationError. */
function readAnswer(message: Anthropic.Beta.BetaMessage, constrained: boolean): unknown {
  if (message.stop_reason === "refusal") {
    throw new StaffGenerationError("refusal", "the model declined the request");
  }
  if (message.stop_reason === "max_tokens") {
    throw new StaffGenerationError("max_tokens", "the answer was cut off (max_tokens)");
  }
  const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  try {
    return constrained ? JSON.parse(text) : extractJson(text);
  } catch {
    throw new StaffGenerationError("invalid_output", "the answer is not valid JSON");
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
      const format = () =>
        renderTemplate(sharedText(staff, SHARED_TEXT_FILES.outputFormatTemplate), {
          schema: JSON.stringify(withoutMeta(outputSchema), null, 2),
        });
      const send = (constrained: boolean, messages: Anthropic.Beta.BetaMessageParam[]) =>
        client.beta.messages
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
            messages,
          })
          .finalMessage();

      let constrained = !tooLargeForGrammar.has(outputSchema);
      const first = (): Anthropic.Beta.BetaMessageParam => ({
        role: "user",
        content: constrained ? user : `${user}\n\n${format()}`,
      });
      let messages = [first()];
      let message = await call(async () => {
        try {
          return await send(constrained, messages);
        } catch (error) {
          if (!constrained || !grammarTooLarge(error)) throw error;
          tooLargeForGrammar.add(outputSchema);
          constrained = false;
          messages = [first()];
          return send(false, messages);
        }
      });
      let output = readAnswer(message, constrained);

      // Structured outputs does not enforce every rule (lengths, limits), and the
      // text form enforces none: give the role one chance to repair its answer.
      const validation = validateOutput(outputSchema, output);
      if (!validation.ok) {
        messages = [
          ...messages,
          { role: "assistant", content: message.content as unknown as Anthropic.Beta.BetaContentBlockParam[] },
          {
            role: "user",
            content: renderTemplate(sharedText(staff, SHARED_TEXT_FILES.repairTemplate), {
              fouten: validation.errors.slice(0, 10).map((e) => `- ${e}`).join("\n"),
            }),
          },
        ];
        message = await call(() => send(constrained, messages));
        output = readAnswer(message, constrained);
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
