import type { RemoteStatus } from "../../../shared/remote.ts";

export type DevicesRowKey =
  "rowNone" | "rowReady" | "rowOne" | "rowMany" | "rowAway" | "rowAwayOne" | "rowBroken";

// How the other devices are, in a few words.
export function devicesRowKey(status: Pick<RemoteStatus, "step" | "broken">, count: number): DevicesRowKey {
  if (status.broken) return "rowBroken";
  if (status.step !== "ready") return count === 0 ? "rowNone" : count === 1 ? "rowAwayOne" : "rowAway";
  if (count === 0) return "rowReady";
  return count === 1 ? "rowOne" : "rowMany";
}
