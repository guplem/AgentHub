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
  | "available"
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
  // With automatic updates off, the person can install it: that comes before any older failure.
  if (status.available && !status.auto) return "available";
  if (failsForLong(status, now)) return "failing";
  if (status.available) return "available";
  if (status.latest !== null && status.latest === status.current) return "upToDate";
  return null;
}

// The answer to "Check for updates". `before` is the last check when the person pressed it. Null when
// the line of the updates tells it already, such as a version that installs now, or one that is ready.
// `installs`: the press installs a new version, so a failure to install is its answer.
export function checkOutcome(
  status: UpdatesStatus,
  before: string | null,
  installs = true,
): "looking" | "newest" | "failed" | "installFailed" | null {
  if (status.phase !== "idle" && status.phase !== "checking") return null;
  if (status.phase === "checking" || status.lastCheckAt === before) return "looking";
  if (status.failedAt === "check") return "failed";
  if (status.failedAt === "install") return installs ? "installFailed" : null;
  return status.available ? null : "newest";
}

// One press in the dialog that looks for a version: what stood before it, and whether it installs.
export interface UpdateAsk {
  readonly before: string | null;
  readonly current: string;
  readonly installs: boolean;
}

export type UpdateStep =
  | "checking"
  | "available"
  | "checkNewest"
  | "checkFailed"
  | "installFailed"
  | "installing"
  | "waiting"
  | "restarting"
  | "restartNeeded"
  | "upToDate";

// What the dialog says after a press.
export function updateStep(status: UpdatesStatus, ask: UpdateAsk): UpdateStep {
  // Agent Hub started again with the new version.
  if (status.current !== ask.current) return "upToDate";
  if (status.phase === "installing" || status.phase === "waiting" || status.phase === "restarting")
    return status.phase;
  if (status.phase === "restart_needed") return "restartNeeded";
  switch (checkOutcome(status, ask.before, ask.installs)) {
    case "looking":
      return "checking";
    case "newest":
      return "checkNewest";
    case "failed":
      return "checkFailed";
    case "installFailed":
      return "installFailed";
    case null:
      return "available";
  }
}
