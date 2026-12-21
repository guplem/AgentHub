import { useCallback, useEffect, useState } from "react";
import { backupsChanged, BackupsView } from "../../../shared/backups.ts";
import { streamReset } from "../../../shared/events.ts";
import { api } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import { usePreferences } from "../../app/preferences.tsx";
import { useT } from "../../app/i18n/index.ts";
import { messages } from "./messages.ts";
import { agoText } from "./words.ts";

export interface Backups {
  readonly view: BackupsView | undefined;
  readonly failed: boolean;
  readonly reload: () => void;
  // Shows an answer of the server at once.
  readonly set: (view: BackupsView) => void;
}

// The state of the backups, kept fresh by `backups.changed`.
export function useBackups(): Backups {
  const [view, setView] = useState<BackupsView | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => {
    api.get("/api/backups", BackupsView).then(
      (value) => {
        setView(value);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, []);
  useEffect(reload, [reload]);
  useEvent(backupsChanged, setView);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) reload();
  });
  return { view, failed, reload, set: setView };
}

export interface BackupHealth {
  // True when the person must do something: settings show a red mark.
  readonly broken: boolean;
  readonly lastCopyAt: string | null;
}

// The health of the backups at a glance. Undefined while it loads.
export function useBackupHealth(): BackupHealth | undefined {
  const { view } = useBackups();
  return view === undefined ? undefined : { broken: view.state === "problem", lastCopyAt: view.lastCopyAt };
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
