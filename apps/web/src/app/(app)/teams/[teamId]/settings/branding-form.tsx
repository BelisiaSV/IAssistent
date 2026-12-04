"use client";

import { TEAM_LOGO_MIME_TYPES } from "@iassistent/db";
import { type FormEvent, startTransition, useActionState, useEffect, useState } from "react";

import { Alert, Button, Field, Input } from "@/components/ui";
import { messages } from "@/lib/messages";

import { type FormState, saveTeamBranding } from "./actions";

const m = messages.settings.branding;
const f = messages.teamForm;

/** Club name, team name, colours and logo of the team. */
export function BrandingForm({
  teamId,
  initial,
  logoUrl,
  canEdit,
}: {
  teamId: string;
  initial: { name: string; clubName: string; primaryColor: string; secondaryColor: string };
  logoUrl: string | null;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveTeamBranding.bind(null, teamId), {});
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(initial.secondaryColor);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // Submit manually so React does not reset the form (and the chosen logo) on errors.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  const shown = preview ?? logoUrl;

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div>
        <h2 className="font-semibold">{m.title}</h2>
        <p className="text-sm text-slate-600">{m.hint}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={f.clubName}>
          <Input name="clubName" required maxLength={120} defaultValue={initial.clubName} disabled={!canEdit} />
        </Field>
        <Field label={f.name}>
          <Input name="name" required maxLength={120} defaultValue={initial.name} disabled={!canEdit} />
        </Field>
        <Field label={f.primaryColor}>
          <input
            name="primaryColor"
            type="color"
            value={primaryColor}
            onChange={(e) => setPrimaryColor(e.target.value)}
            disabled={!canEdit}
            className="h-10 w-full cursor-pointer rounded-md border border-slate-300"
          />
        </Field>
        <Field label={f.secondaryColor}>
          <input
            name="secondaryColor"
            type="color"
            value={secondaryColor}
            onChange={(e) => setSecondaryColor(e.target.value)}
            disabled={!canEdit}
            className="h-10 w-full cursor-pointer rounded-md border border-slate-300"
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-700">{m.currentLogo}</p>
          <div
            className="flex h-16 w-16 items-center justify-center rounded-xl ring-1 ring-slate-200"
            style={{ backgroundColor: primaryColor }}
          >
            {shown ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL or local preview
              <img src={shown} alt="" className="h-12 w-12 object-contain" />
            ) : (
              <span className="px-1 text-center text-[10px]" style={{ color: secondaryColor }}>
                {m.noLogo}
              </span>
            )}
          </div>
        </div>
        {canEdit && (
          <Field label={m.newLogo} hint={f.logoHint}>
            <input
              name="logo"
              type="file"
              accept={TEAM_LOGO_MIME_TYPES.join(",")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : null);
              }}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
            />
          </Field>
        )}
      </div>
      {canEdit && (
        <Button type="submit" disabled={pending}>
          {pending ? f.submitting : m.submit}
        </Button>
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
    </form>
  );
}
