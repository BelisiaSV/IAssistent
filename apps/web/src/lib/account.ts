import "server-only";

import { cache } from "react";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export interface AccountSettings {
  /** Pilot account: only the pilot modules are visible. */
  pilot: boolean;
  /** The AI staff uses the real AI for this account. */
  realAi: boolean;
}

/** The pilot settings of the signed-in account (set by a platform admin). */
export const accountSettings = cache(async (): Promise<AccountSettings> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("coaches").select("pilot, real_ai").eq("id", user.id).maybeSingle();
  return { pilot: data?.pilot ?? false, realAi: data?.real_ai ?? false };
});
