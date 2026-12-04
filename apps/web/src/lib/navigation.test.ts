import { describe, expect, it } from "vitest";

import { chooseStaffProvider } from "./ai-choice";
import { activeNav, NAV_ITEMS, navItems, tabHref } from "./navigation";
import { pilotAllows, pilotFallback } from "./pilot-paths";

const team = "11111111-1111-4111-8111-111111111111";
const at = (path: string, query = "") => activeNav(path, new URLSearchParams(query), team);

describe("navigation", () => {
  it("has the eight menus of the head coach", () => {
    expect(NAV_ITEMS.map((i) => i.key)).toEqual(["dashboard", "team", "planning", "staff-room", "tasks", "match-analysis", "library", "reports"]);
  });

  it("finds the menu and tab of a page", () => {
    expect(at(`/teams/${team}`)?.item.key).toBe("dashboard");
    expect(at(`/teams/${team}/players/abc`)?.tab.teamPath).toBe("/players");
    expect(at("/profile/vision")?.item.key).toBe("team");
    expect(at(`/teams/${team}/reports`)?.tab.teamPath).toBe("/reports");
    expect(at(`/teams/${team}/reports/load`)?.tab.teamPath).toBe("/reports/load");
    expect(at(`/teams/${team}/weeks/2026-11-16`)?.tab.teamPath).toBe("/microcycle");
    expect(at(`/teams/${team}/microcycle`)?.tab.teamPath).toBe("/microcycle");
    expect(at("/account")).toBeNull();
  });

  it("tells exercises and set pieces apart by the filter", () => {
    expect(at("/exercises")?.tab.href).toBe("/exercises");
    expect(at("/exercises", "soort=set_piece")?.tab.href).toBe("/exercises?soort=set_piece");
    expect(at("/exercises/abc")?.tab.href).toBe("/exercises");
    expect(at("/exercises/bank")?.tab.href).toBe("/exercises/bank");
    expect(at("/exercises/bank/OEF-007")?.tab.href).toBe("/exercises/bank");
  });

  it("keeps the menu that opened the week page", () => {
    expect(at(`/teams/${team}/weeks/2026-11-16`, "menu=match")?.item.key).toBe("match-analysis");
    expect(at(`/teams/${team}/weeks/2026-11-16`, "menu=match")?.tab.teamPath).toBe("/match");
    expect(at(`/teams/${team}/weeks/2026-11-16`, "menu=load")?.tab.teamPath).toBe("/load");
  });

  it("only opens team tabs with a team", () => {
    const players = NAV_ITEMS[1]!.tabs[0]!;
    expect(tabHref(players, null)).toBeNull();
    expect(tabHref(players, team)).toBe(`/teams/${team}/players`);
  });
});

describe("pilot navigation", () => {
  const team = "/teams/0b6a6c1e-5d1a-4c3e-9f7a-2a1b3c4d5e6f";

  it("shows only the pilot menus and tabs", () => {
    const items = navItems(true);
    expect(items.map((i) => i.key)).toEqual(["dashboard", "team", "planning", "staff-room"]);
    expect(items.find((i) => i.key === "team")!.tabs.map((t) => t.teamPath)).toEqual(["/players", "/settings"]);
    expect(items.find((i) => i.key === "planning")!.tabs.map((t) => t.teamPath)).toEqual(["/microcycle"]);
    expect(navItems(false)).toBe(NAV_ITEMS);
  });

  it("allows the pilot pages and what they link to", () => {
    for (const path of [
      "/teams",
      team,
      `${team}/players`,
      `${team}/players/0b6a6c1e-5d1a-4c3e-9f7a-2a1b3c4d5e6f`,
      `${team}/settings`,
      `${team}/staff-room`,
      `${team}/staff-room/0b6a6c1e-5d1a-4c3e-9f7a-2a1b3c4d5e6f`,
      `${team}/microcycle`,
      `${team}/weeks/2026-12-07/print/days`,
      "/exercises/bank/OEF-007",
      "/exercises/0b6a6c1e-5d1a-4c3e-9f7a-2a1b3c4d5e6f",
      "/account",
    ]) {
      expect(pilotAllows(path), path).toBe(true);
    }
  });

  it("blocks everything else", () => {
    for (const path of [
      `${team}/lineups`,
      `${team}/presentation`,
      `${team}/weeks/2026-12-07`,
      `${team}/tasks`,
      `${team}/periodization`,
      "/exercises",
      "/exercises/bank",
      "/exercises/new",
      "/profile/vision",
      "/clubs/join",
      "/teams/new",
      "/admin/clubs",
    ]) {
      expect(pilotAllows(path), path).toBe(false);
    }
  });

  it("falls back to the team of the page", () => {
    expect(pilotFallback(`${team}/presentation`)).toBe(team);
    expect(pilotFallback("/exercises")).toBe("/teams");
  });

  it("uses the real AI only with a key, for the platform or the account", () => {
    expect(chooseStaffProvider({}, true)).toBe("example");
    expect(chooseStaffProvider({ ANTHROPIC_API_KEY: "k" }, false)).toBe("example");
    expect(chooseStaffProvider({ ANTHROPIC_API_KEY: "k" }, true)).toBe("anthropic");
    expect(chooseStaffProvider({ ANTHROPIC_API_KEY: "k", STAFF_AI_PROVIDER: "anthropic" }, false)).toBe("anthropic");
  });
});
