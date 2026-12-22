import type { DesktopSettingsView } from "../../../shared/desktop.ts";
import type { UpdateLine } from "./update-text.ts";

export type ComputerRowKey =
  "rowUpdate" | "rowNoUpdate" | "rowAsleep" | "rowOther" | "rowStarts" | "rowByHand" | "rowAwake";

// The words of the line of this computer: what needs the person first, then how it works.
export function computerRowKeys(
  settings: Pick<DesktopSettingsView, "startsWithComputer" | "keepAwake" | "keepAwakeAvailable"> | undefined,
  updates: UpdateLine,
): readonly ComputerRowKey[] {
  if (updates === "available") return ["rowUpdate"];
  if (updates === "failing") return ["rowNoUpdate"];
  if (settings === undefined) return [];
  const { startsWithComputer: starts, keepAwake, keepAwakeAvailable } = settings;
  if (keepAwake && !keepAwakeAvailable) return ["rowAsleep"];
  const start = starts === null ? "rowOther" : starts ? "rowStarts" : "rowByHand";
  return keepAwake ? [start, "rowAwake"] : [start];
}
