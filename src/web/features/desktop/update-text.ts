import type { UpdatesStatus } from "../../../shared/updates.ts";

// A short failure is normal, such as a laptop with no network for an hour: the page shows a
// problem only after a day.
const failureShownAfterMs = 24 * 60 * 60_000;

export type UpdateLine =
  | "development"
  | "noKey"
  | "checking"
  | "installing"
  | "waiting"
  | "restarting"
  | "restartNeeded"
  | "failing"
  | "upToDate"
  | null;

export function failsForLong(status: UpdatesStatus, now: number): boolean {
  return status.failingSince !== null && now - Date.parse(status.failingSince) >= failureShownAfterMs;
}

// The one line that says what the updates do now.
export function updateLine(status: UpdatesStatus, now: number): UpdateLine {
  if (status.unavailable === "development") return "development";
  if (status.unavailable === "no_key") return "noKey";
  if (status.phase === "checking") return "checking";
  if (status.phase === "installing") return "installing";
  if (status.phase === "waiting") return "waiting";
  if (status.phase === "restarting") return "restarting";
  if (status.phase === "restart_needed") return "restartNeeded";
  if (failsForLong(status, now)) return "failing";
  if (status.latest !== null && status.latest === status.current) return "upToDate";
  return null;
}
