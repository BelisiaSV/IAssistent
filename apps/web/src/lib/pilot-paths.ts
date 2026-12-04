/**
 * Pages of a pilot account (`coaches.pilot`). Kept apart from the navigation
 * so the proxy can use it without the UI texts.
 */

const TEAM = "/teams/[0-9a-f-]{36}";
const UUID = "[0-9a-f-]{36}";

/**
 * The pages a pilot account may open: the pilot modules plus what they link to
 * (the print pages of the week, a staff task, the exercises in a week plan,
 * the account). Everything else sends him back to his team.
 */
const PILOT_PATHS = [
  /^\/$/,
  /^\/teams$/,
  new RegExp(`^${TEAM}$`),
  new RegExp(`^${TEAM}/(players|settings|staff-room|staff|microcycle)(/.*)?$`),
  new RegExp(`^${TEAM}/tasks/${UUID}$`),
  new RegExp(`^${TEAM}/weeks/[0-9-]+/print(/.*)?$`),
  new RegExp(`^/exercises/${UUID}$`),
  /^\/exercises\/bank\/[^/]+$/,
  /^\/account(\/.*)?$/,
];

/** Whether a pilot account may open this page. */
export function pilotAllows(pathname: string): boolean {
  return PILOT_PATHS.some((p) => p.test(pathname));
}

/** Where a pilot goes instead of a page outside the pilot: his team, or the team list. */
export function pilotFallback(pathname: string): string {
  return new RegExp(`^${TEAM}`).exec(pathname)?.[0] ?? "/teams";
}
