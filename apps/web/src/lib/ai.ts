import "server-only";

import {
  anthropicProvider,
  DEFAULT_MODEL,
  exampleProvider,
  parseEffort,
  type StaffModelProvider,
} from "@iassistent/staff-engine";

import { accountSettings } from "@/lib/account";
import { chooseStaffProvider } from "@/lib/ai-choice";

/**
 * Which model the AI staff uses for the signed-in account. Default: test mode
 * (no AI, content from /staff/*\/voorbeelden). The real AI runs when
 * ANTHROPIC_API_KEY is set (server-side only, never NEXT_PUBLIC_) and either
 * STAFF_AI_PROVIDER=anthropic (the whole platform) or a platform admin turned
 * on the real AI for this account (`coaches.real_ai`, e.g. a pilot).
 * STAFF_AI_MODEL and STAFF_AI_EFFORT (low/medium/high/xhigh/max) tune cost.
 */
export async function getStaffProvider(): Promise<StaffModelProvider> {
  const { realAi } = await accountSettings();
  if (chooseStaffProvider({ STAFF_AI_PROVIDER: process.env.STAFF_AI_PROVIDER, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY }, realAi) === "anthropic") {
    return anthropicProvider({
      model: process.env.STAFF_AI_MODEL || DEFAULT_MODEL,
      effort: parseEffort(process.env.STAFF_AI_EFFORT),
    });
  }
  return exampleProvider;
}
