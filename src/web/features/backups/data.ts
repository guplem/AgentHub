import { useCallback, useEffect, useState } from "react";
import { backupsChanged, BackupsView } from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { usePreferences } from "../../app/preferences.tsx";
import type { HealthProblem } from "../../app/feature.ts";
import { text, useT } from "../../app/i18n/index.ts";
import { messages } from "./messages.ts";
import { stateMessages } from "./state-messages.ts";
import { agoText } from "./words.ts";
import type { Press } from "../../app/ui/index.ts";
import { loadSeen } from "../../app/use-again.ts";

export interface Backups {
  readonly view: BackupsView | undefined;
  readonly failed: boolean;
  readonly reload: Press;
  // Shows an answer of the server at once.
  readonly set: (view: BackupsView) => void;
}

// The state of the backups, kept fresh by `backups.changed`.
export function useBackups(): Backups {
  const [view, setView] = useState<BackupsView | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const reload: Press = useCallback(() => {
    return loadSeen(
      api.get("/api/backups", BackupsView).then(
        (value) => {
          setView(value);
          setFailed(false);
        },
        () => {
          setFailed(true);
        },
      ),
    );
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useEvent(backupsChanged, setView);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  return { view, failed, reload, set: setView };
}

const healthy: readonly HealthProblem[] = [];
const broken: readonly HealthProblem[] = [
  {
    id: "backups",
    area: "backups",
    title: text(stateMessages, "state-problem"),
    text: text(messages, "healthText"),
    action: text(messages, "healthFix"),
    to: "/settings/backups",
  },
];

// A place that is away for a few days is no problem: `view.state` decides.
export function useBackupHealth(): readonly HealthProblem[] {
  const { view } = useBackups();
  return view?.state === "problem" ? broken : healthy;
}

// Words for how long ago something was. They stay true while the page is open.
export function useAgo(): (iso: string) => string {
  const t = useT(messages);
  const { language } = usePreferences();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  // A copy can end after the last tick.
  return (iso) => agoText(iso, Math.max(now, Date.parse(iso)), language, t("justNow"));
}
