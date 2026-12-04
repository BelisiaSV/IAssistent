"use client";

import { useActionState, useRef } from "react";

import { messages } from "@/lib/messages";

import { type PilotState, setAccountPilot } from "../plans/actions";

const m = messages.plans.accounts;

/** Pilot and real AI of one account: saved as soon as a box is ticked, with feedback. */
export function PilotToggles({ coachId, pilot, realAi }: { coachId: string; pilot: boolean; realAi: boolean }) {
  const [state, action, pending] = useActionState<PilotState, FormData>(setAccountPilot, {});
  const form = useRef<HTMLFormElement>(null);
  const save = () => form.current?.requestSubmit();

  return (
    <form ref={form} action={action} className="flex items-center gap-2 text-xs">
      <input type="hidden" name="coachId" value={coachId} />
      <label className="flex items-center gap-1" title={m.pilotHint}>
        <input type="checkbox" name="pilot" defaultChecked={pilot} onChange={save} disabled={pending} />
        {m.pilot}
      </label>
      <label className="flex items-center gap-1" title={m.realAiHint}>
        <input type="checkbox" name="realAi" defaultChecked={realAi} onChange={save} disabled={pending} />
        {m.realAi}
      </label>
      {!pending && state.ok && <span className="text-emerald-700">{state.ok}</span>}
      {!pending && state.error && <span className="text-red-700">{state.error}</span>}
    </form>
  );
}
