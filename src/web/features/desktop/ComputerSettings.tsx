import { useState, type ReactNode } from "react";
import { DesktopSettingsView } from "../../../shared/desktop.ts";
import { api, useApi } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { Card, Toggle, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// The settings of Agent Hub as a program on this computer, for the settings page.
export function ComputerSettings(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const loaded = useApi("/api/desktop/settings", DesktopSettingsView);
  const [saving, setSaving] = useState(false);
  const settings = loaded.data;
  const setKeepAwake = (keepAwake: boolean): void => {
    setSaving(true);
    api.patch("/api/desktop/settings", { keepAwake }, DesktopSettingsView).then(
      () => {
        setSaving(false);
        loaded.reload();
      },
      () => {
        setSaving(false);
        toast.show("error", t("saveFailed"));
      },
    );
  };
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("title")}</h2>
        {settings !== undefined && (
          <Toggle
            label={t("keepAwake")}
            description={t("keepAwakeText")}
            checked={settings.keepAwake}
            disabled={saving}
            onChange={setKeepAwake}
          />
        )}
        {settings?.keepAwake === true && !settings.keepAwakeAvailable && (
          <p className="page__note">{t("keepAwakeMissing")}</p>
        )}
      </div>
    </Card>
  );
}
