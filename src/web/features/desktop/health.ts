import { useEffect, useMemo } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { useApi } from "../../app/api.ts";
import type { HealthProblem } from "../../app/feature.ts";
import { text } from "../../app/i18n/define.ts";
import { messages } from "./messages.ts";
import { updateLine } from "./update-text.ts";

const pollMs = 10 * 60_000;
const page = "/settings/computer";

// What is broken about Agent Hub on this computer: updates that keep failing, and a computer that
// falls asleep although the person asked it to stay awake.
export function computerProblems(
  settings: DesktopSettingsView | undefined,
  updates: UpdatesStatus | undefined,
  now: number,
): HealthProblem[] {
  const problems: HealthProblem[] = [];
  if (settings?.keepAwake === true && !settings.keepAwakeAvailable)
    problems.push({
      id: "desktop.awake",
      area: "computer",
      title: text(messages, "healthAwake"),
      text: text(messages, "healthAwakeText"),
      action: text(messages, "healthFix"),
      to: page,
    });
  if (updates !== undefined && updateLine(updates, now) === "failing")
    problems.push({
      id: "desktop.updates",
      area: "computer",
      title: text(messages, "healthUpdates"),
      text: text(messages, "healthUpdatesText"),
      action: text(messages, "healthFix"),
      to: page,
    });
  return problems;
}

export function useComputerHealth(): readonly HealthProblem[] {
  const settings = useApi("/api/desktop/settings", DesktopSettingsView);
  const updates = useApi("/api/updates/status", UpdatesStatus);
  const { reload: reloadSettings } = settings;
  const { reload: reloadUpdates } = updates;
  useEffect(() => {
    const timer = setInterval(() => {
      reloadSettings();
      reloadUpdates();
    }, pollMs);
    return () => {
      clearInterval(timer);
    };
  }, [reloadSettings, reloadUpdates]);
  return useMemo(
    () => computerProblems(settings.data, updates.data, Date.now()),
    [settings.data, updates.data],
  );
}
