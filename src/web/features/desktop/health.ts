import { useEffect, useMemo } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import { useApi } from "../../app/api.ts";
import type { HealthProblem } from "../../app/feature.ts";
import { text } from "../../app/i18n/define.ts";
import { messages } from "./messages.ts";
import { failsForLong } from "./update-text.ts";

// A change on this page, such as a switch or an update that worked, reads the health again at once.
const listeners = new Set<() => void>();
export function computerChanged(): void {
  for (const listener of listeners) listener();
}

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
  // Also while it tries again. With automatic updates off, nothing tries, so nothing fails.
  if (updates?.auto === true && updates.unavailable === null && failsForLong(updates, now))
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
    const reload = (): void => {
      reloadSettings();
      reloadUpdates();
    };
    const timer = setInterval(reload, pollMs);
    listeners.add(reload);
    return () => {
      clearInterval(timer);
      listeners.delete(reload);
    };
  }, [reloadSettings, reloadUpdates]);
  return useMemo(
    () => computerProblems(settings.data, updates.data, Date.now()),
    [settings.data, updates.data],
  );
}
