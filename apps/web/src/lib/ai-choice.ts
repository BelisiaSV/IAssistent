/**
 * Which provider the AI staff uses: the real AI needs ANTHROPIC_API_KEY and
 * either STAFF_AI_PROVIDER=anthropic (the whole platform) or an account with
 * the real AI turned on by a platform admin (`coaches.real_ai`).
 */
export function chooseStaffProvider(
  env: { STAFF_AI_PROVIDER?: string; ANTHROPIC_API_KEY?: string },
  realAiAccount: boolean,
): "anthropic" | "example" {
  if (!env.ANTHROPIC_API_KEY) return "example";
  return env.STAFF_AI_PROVIDER === "anthropic" || realAiAccount ? "anthropic" : "example";
}
