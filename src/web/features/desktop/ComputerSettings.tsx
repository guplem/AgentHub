import { useState, type ReactNode } from "react";
import { DesktopSettingsView, type DesktopSettingsChange } from "../../../shared/desktop.ts";
import { api, useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, StepCard, Toggle, useToast } from "../../app/ui/index.ts";
import { computerChanged } from "./health.ts";
import { isThisComputer } from "./this-computer.ts";
import { messages } from "./messages.ts";
import { UpdatesSettings } from "./UpdatesSettings.tsx";

// The settings of Agent Hub as a program on this computer. A change comes only from the computer
// itself: a phone that turned keep-awake off could not reach the sleeping computer again.
export function ComputerSettings({
  heading = true,
  problems = true,
  updates = true,
}: {
  // False where only the way the computer works is asked.
  readonly updates?: boolean;
  readonly heading?: boolean;
  // False where the page around it tells the problems already.
  readonly problems?: boolean;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const loaded = useApi("/api/desktop/settings", DesktopSettingsView);
  const [saving, setSaving] = useState(false);
  const here = isThisComputer(window.location.hostname);
  const settings = loaded.data;
  const change = (wanted: DesktopSettingsChange): void => {
    setSaving(true);
    api.patch("/api/desktop/settings", wanted, DesktopSettingsView).then(
      () => {
        setSaving(false);
        loaded.reload();
        computerChanged();
      },
      () => {
        setSaving(false);
        toast.show("error", t("saveFailed"));
      },
    );
  };
  return (
    <StepCard>
      <div className="stack">
        {heading && <h2 className="page__heading">{t("title")}</h2>}
        {loaded.error !== null && settings === undefined && (
          <>
            <p className="page__note">{t("loadFailed")}</p>
            <Button variant="secondary" onClick={loaded.reload}>
              {t("retry")}
            </Button>
          </>
        )}
        {settings !== undefined && settings.startsWithComputer !== null && (
          <Toggle
            label={t("autostart")}
            description={t("autostartText")}
            checked={settings.startsWithComputer}
            disabled={saving || !here}
            onChange={(startsWithComputer) => {
              change({ startsWithComputer });
            }}
          />
        )}
        {settings !== undefined && (
          <Toggle
            label={t("keepAwake")}
            description={t("keepAwakeText")}
            checked={settings.keepAwake}
            disabled={saving || !here || (!settings.keepAwakeAvailable && !settings.keepAwake)}
            onChange={(keepAwake) => {
              change({ keepAwake });
            }}
          />
        )}
        {settings !== undefined && !settings.keepAwakeAvailable && (
          <p className="page__note">{settings.keepAwake ? t("keepAwakeStopped") : t("keepAwakeMissing")}</p>
        )}
        {updates && <UpdatesSettings here={here} problems={problems} />}
        {settings !== undefined && !here && <p className="page__note">{t("onlyHere")}</p>}
      </div>
    </StepCard>
  );
}
