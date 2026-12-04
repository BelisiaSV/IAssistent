import { TEAM_LOGOS_BUCKET } from "@iassistent/db";
import Link from "next/link";

import { accountSettings } from "@/lib/account";
import { themeForTeam } from "@/lib/animation/team-theme";
import { messages } from "@/lib/messages";
import { cardRules } from "@/lib/players/cards";
import { formationCatalog } from "@/lib/staff";
import { ageCategory } from "@/lib/teams/age-categories";
import { teamFormation } from "@/lib/teams/formation";
import { createClient } from "@/lib/supabase/server";
import { getTeamContext } from "@/lib/teams/queries";
import { trainingScheduleSchema } from "@/lib/weeks/validation";

import { BrandingForm } from "./branding-form";
import { CardRulesForm } from "./card-rules-form";
import { ClubLink } from "./club-link";
import { ScheduleForm } from "./schedule-form";
import { DisplayForm } from "./display-form";
import { VenueForm } from "./venue-form";

const m = messages.settings;

export default async function TeamSettingsPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const [{ team, canEdit }, { pilot }] = await Promise.all([getTeamContext(teamId), accountSettings()]);
  const schedule = trainingScheduleSchema.safeParse(team.training_schedule);
  const display = themeForTeam(team.animation_settings);
  let logoUrl: string | null = null;
  if (team.logo_path) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from(TEAM_LOGOS_BUCKET).createSignedUrl(team.logo_path, 3600);
    logoUrl = data?.signedUrl ?? null;
  }
  const branding = (
    <BrandingForm
      teamId={team.id}
      initial={{ name: team.name, clubName: team.club_name, primaryColor: team.primary_color, secondaryColor: team.secondary_color }}
      logoUrl={logoUrl}
      canEdit={canEdit}
    />
  );
  const scheduleForm = <ScheduleForm teamId={team.id} initial={schedule.success ? schedule.data : []} canEdit={canEdit} />;

  // A pilot account sees only the training days, the colours and the logo.
  if (pilot) {
    return (
      <div className="space-y-6">
        <p className="text-sm text-slate-600">{m.intro(team.name)}</p>
        {scheduleForm}
        {branding}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">{m.intro(team.name)}</p>
      {branding}
      <VenueForm
        teamId={team.id}
        initial={{ homeAddress: team.home_address ?? "", formation: teamFormation(team.default_formation).code, ageCategory: ageCategory(team.age_category) }}
        formations={formationCatalog.formaties.map((f) => ({ code: f.code, naam: f.naam }))}
        canEdit={canEdit}
      />
      <CardRulesForm teamId={team.id} initial={cardRules(team)} canEdit={canEdit} />
      {scheduleForm}
      <p className="text-sm text-slate-600">
        {m.seasonMoved}{" "}
        <Link href={`/teams/${team.id}/periodization`} className="font-medium text-brand hover:underline">
          {messages.nav.periodization} →
        </Link>
      </p>

      <div id="weergave" className="scroll-mt-6">
      <DisplayForm
        teamId={team.id}
        initial={{ stijl: display.settings.stijl, logo_op_schijfjes: display.settings.logo_op_schijfjes }}
        theme={display.theme}
        hasLogo={!!team.logo_path}
        canEdit={canEdit}
      />
      </div>

      <ClubLink team={team} canEdit={canEdit} />
    </div>
  );
}
