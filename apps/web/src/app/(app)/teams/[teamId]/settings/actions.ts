"use server";

import { type TablesUpdate, TEAM_LOGOS_BUCKET } from "@iassistent/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { messages } from "@/lib/messages";
import { animationSettingsSchema, compactSettings } from "@/lib/animation/team-theme";
import { formationCatalog } from "@/lib/staff";
import { AGE_CATEGORIES } from "@/lib/teams/age-categories";
import { checkLogo, teamInputSchema } from "@/lib/teams/validation";
import { createClient } from "@/lib/supabase/server";
import { addDays, isIsoDate, mondayOf, todayInBelgium } from "@/lib/weeks/dates";
import { trainingScheduleSchema, type WeekTraining } from "@/lib/weeks/validation";

export type FormState = { error?: string; success?: string };

const e = messages.weeks.errors;
const s = messages.settings;
const uuid = z.uuid();

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value ?? ""));
  } catch {
    return undefined;
  }
}

/**
 * Saves the fixed training days of the team. Optionally also for the weeks
 * from this week on that are open but have no week document yet.
 */
export async function saveTrainingSchedule(
  teamId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!uuid.safeParse(teamId).success) return { error: e.saveFailed };
  const parsed = trainingScheduleSchema.safeParse(parseJson(formData.get("schedule")));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? e.saveFailed };
  const applyToOpenWeeks = formData.get("applyToOpenWeeks") === "1";

  await requireUser();
  const supabase = await createClient();
  const schedule = [...parsed.data].sort((a, b) => a.weekday - b.weekday);
  const { data, error } = await supabase
    .from("teams")
    .update({ training_schedule: schedule })
    .eq("id", teamId)
    .select("id");
  if (error || !data?.length) {
    console.error("saveTrainingSchedule failed", error);
    return { error: e.saveFailed };
  }

  let updated = 0;
  if (applyToOpenWeeks) {
    const { data: weeks } = await supabase
      .from("week_plans")
      .select("id, week_start, matches, staff_runs(id)")
      .eq("team_id", teamId)
      .gte("week_start", mondayOf(todayInBelgium()));
    for (const week of weeks ?? []) {
      if (week.staff_runs?.length) continue;
      const matchDates = new Set(((week.matches ?? []) as { date: string }[]).map((m) => m.date));
      const trainings: WeekTraining[] = schedule
        .map((slot) => ({ date: addDays(week.week_start, slot.weekday - 1), start: slot.start, duration_min: slot.duration_min }))
        .filter((t) => !matchDates.has(t.date));
      const { error: weekError } = await supabase.from("week_plans").update({ trainings }).eq("id", week.id);
      if (weekError) console.error("saveTrainingSchedule: week", weekError);
      else updated++;
    }
  }

  revalidatePath(`/teams/${teamId}`, "layout");
  return { success: updated ? s.schedule.savedWithWeeks(updated) : s.schedule.saved };
}

const optionalDate = z.union([z.literal("").transform(() => null), z.string().refine(isIsoDate, e.date)]);
const cycle = z.coerce.number().refine((n) => [4, 6, 8].includes(n), e.cycle);
const seasonSchema = z
  .object({
    preparationStartDate: optionalDate,
    preparationWeeks: cycle,
    competitionStartDate: optionalDate,
    competitionWeeks: cycle,
  })
  .refine(
    (v) => !v.preparationStartDate || !v.competitionStartDate || v.preparationStartDate < v.competitionStartDate,
    { message: s.season.order, path: ["preparationStartDate"] },
  );

/** Saves the season planning: preparation and competition, each with its cycle. */
export async function saveSeasonSettings(
  teamId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!uuid.safeParse(teamId).success) return { error: e.saveFailed };
  const parsed = seasonSchema.safeParse({
    preparationStartDate: String(formData.get("preparationStartDate") ?? ""),
    preparationWeeks: formData.get("preparationWeeks"),
    competitionStartDate: String(formData.get("competitionStartDate") ?? ""),
    competitionWeeks: formData.get("competitionWeeks"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? e.saveFailed };

  await requireUser();
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase
    .from("teams")
    .update({
      preparation_start_date: v.preparationStartDate,
      preparation_weeks: v.preparationWeeks,
      competition_start_date: v.competitionStartDate,
      periodization_weeks: v.competitionWeeks,
    })
    .eq("id", teamId)
    .select("id");
  if (error || !data?.length) {
    console.error("saveSeasonSettings failed", error);
    return { error: e.saveFailed };
  }
  revalidatePath(`/teams/${teamId}`, "layout");
  return { success: s.season.saved };
}

/** Saves how animations look for this team (style, colours, logo on the tokens). */
export async function saveAnimationSettings(
  teamId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!uuid.safeParse(teamId).success) return { error: e.saveFailed };
  const value = (name: string) => {
    const v = String(formData.get(name) ?? "");
    return v === "" ? undefined : v;
  };
  const parsed = animationSettingsSchema.safeParse({
    stijl: value("stijl"),
    eigen: value("eigen"),
    tegenstander: value("tegenstander"),
    neutraal: value("neutraal"),
    doelman_eigen: value("doelman_eigen"),
    doelman_tegenstander: value("doelman_tegenstander"),
    logo_op_schijfjes: value("logo_op_schijfjes"),
  });
  if (!parsed.success) return { error: e.saveFailed };

  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .update({ animation_settings: compactSettings(parsed.data) })
    .eq("id", teamId)
    .select("id");
  if (error || !data?.length) {
    console.error("saveAnimationSettings failed", error);
    return { error: e.saveFailed };
  }
  revalidatePath(`/teams/${teamId}/settings`);
  return { success: s.display.saved };
}

const teamDetailsSchema = z.object({
  homeAddress: z.string().trim().max(200, s.venue.tooLong).transform((v) => v || null),
  formation: z.string().refine((code) => formationCatalog.formaties.some((f) => f.code === code), s.venue.formationInvalid),
  ageCategory: z.enum(AGE_CATEGORIES, messages.teamForm.errors.ageCategory),
});

/** Saves the own ground (shown with home matches) and the formation on the dashboard. */
export async function saveTeamDetails(teamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (!uuid.safeParse(teamId).success) return { error: e.saveFailed };
  const parsed = teamDetailsSchema.safeParse({
    homeAddress: String(formData.get("homeAddress") ?? ""),
    formation: String(formData.get("formation") ?? ""),
    ageCategory: String(formData.get("ageCategory") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? e.saveFailed };

  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .update({ home_address: parsed.data.homeAddress, default_formation: parsed.data.formation, age_category: parsed.data.ageCategory })
    .eq("id", teamId)
    .select("id");
  if (error || !data?.length) {
    console.error("saveTeamDetails failed", error);
    return { error: e.saveFailed };
  }
  revalidatePath(`/teams/${teamId}`, "layout");
  return { success: s.venue.saved };
}

const cardRulesSchema = z.object({
  yellowLimit: z.coerce.number().int().min(1).max(20),
  yellowBan: z.coerce.number().int().min(0).max(10),
  redBan: z.coerce.number().int().min(0).max(20),
});

/** Saves how cards lead to a suspension (for the Team Manager in the staff meeting). */
export async function saveCardRules(teamId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const c = messages.cards.rules;
  if (!uuid.safeParse(teamId).success) return { error: e.saveFailed };
  const parsed = cardRulesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: c.invalid };
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("teams")
    .update({ yellow_card_limit: parsed.data.yellowLimit, yellow_card_ban: parsed.data.yellowBan, red_card_ban: parsed.data.redBan })
    .eq("id", teamId);
  if (error) {
    console.error("saveCardRules failed", error);
    return { error: e.saveFailed };
  }
  revalidatePath(`/teams/${teamId}/settings`);
  return { success: c.saved };
}

const brandingSchema = teamInputSchema.pick({ name: true, clubName: true, primaryColor: true, secondaryColor: true });

/** Club name, team name, colours and (optionally) a new logo of the team. */
export async function saveTeamBranding(
  teamId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!uuid.safeParse(teamId).success) return { error: s.branding.failed };
  const parsed = brandingSchema.safeParse({
    name: formData.get("name") ?? "",
    clubName: formData.get("clubName") ?? "",
    primaryColor: formData.get("primaryColor") ?? "",
    secondaryColor: formData.get("secondaryColor") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? s.branding.failed };
  const logo = formData.get("logo");
  const logoFile = logo instanceof File ? logo : null;
  const logoBytes = logoFile && logoFile.size > 0 ? new Uint8Array(await logoFile.arrayBuffer()) : null;
  const logoCheck = checkLogo(logoFile?.size ?? 0, logoBytes?.subarray(0, 16) ?? new Uint8Array());
  if (!logoCheck.ok) return { error: logoCheck.error };

  await requireUser();
  const supabase = await createClient();
  const input = parsed.data;
  const update: TablesUpdate<"teams"> = {
    name: input.name,
    club_name: input.clubName,
    primary_color: input.primaryColor,
    secondary_color: input.secondaryColor,
  };
  if (logoCheck.kind && logoBytes) {
    const path = `${teamId}/logo.${logoCheck.kind.extension}`;
    const upload = await supabase.storage
      .from(TEAM_LOGOS_BUCKET)
      .upload(path, logoBytes, { contentType: logoCheck.kind.mimeType, upsert: true });
    if (upload.error) {
      console.error("saveTeamBranding: logo upload failed", upload.error);
      return { error: s.branding.logoFailed };
    }
    update.logo_path = path;
  }
  const { data, error } = await supabase.from("teams").update(update).eq("id", teamId).select("id");
  if (error || !data?.length) {
    console.error("saveTeamBranding failed", error);
    return { error: s.branding.failed };
  }
  revalidatePath("/", "layout");
  return { success: s.branding.saved };
}
