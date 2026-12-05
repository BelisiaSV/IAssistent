"use client";

import { useRef, useState } from "react";

import { messages } from "@/lib/messages";

import { ZoneMap } from "./zone-map";

const m = messages.exerciseBank.filters;

/**
 * The zone filter of the exercise bank: click zones on the pitch, the form is
 * sent at once and shows the exercises played in one of those zones.
 */
export function ZoneFilter({ name = "zone", initial }: { name?: string; initial: number[] }) {
  const [zones, setZones] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const change = (next: number[]) => {
    setZones(next);
    if (input.current) input.current.value = next.join(",");
    input.current?.form?.requestSubmit();
  };
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-slate-600">{m.zonesTitle}</p>
      <div className="w-40">
        <ZoneMap
          zones={zones}
          className="w-full"
          onToggle={(zone) => change(zones.includes(zone) ? zones.filter((z) => z !== zone) : [...zones, zone].sort((a, b) => a - b))}
        />
      </div>
      <p className="text-xs text-slate-500">{zones.length ? m.zonesChosen(zones) : m.zonesHint}</p>
      {zones.length > 0 && (
        <button type="button" onClick={() => change([])} className="text-xs text-slate-600 hover:underline">
          {m.allZones}
        </button>
      )}
      <input ref={input} type="hidden" name={name} defaultValue={zones.join(",")} />
    </div>
  );
}
