import type { ReactNode } from "react";
import type { WebFeature } from "../../app/feature.ts";
import { text, useT } from "../../app/i18n/index.ts";
import { usePreferences, type LanguageChoice } from "../../app/preferences.tsx";
import type { ThemeChoice } from "../../app/theme.ts";
import { Link } from "../../app/router.tsx";
import { Card, Choice, Icon } from "../../app/ui/index.ts";
import { BackupsSummary } from "../backups/index.tsx";
import { ComputerSettings } from "../desktop/index.tsx";
import { DevicesList, NotificationsSwitch } from "../remote/index.tsx";
import { messages } from "./messages.ts";

function SettingsPage(): ReactNode {
  const t = useT(messages);
  const preferences = usePreferences();
  const themes = [
    { id: "system", label: t("themeSystem"), icon: "monitor" },
    { id: "light", label: t("themeLight"), icon: "sun" },
    { id: "dark", label: t("themeDark"), icon: "moon" },
  ] as const;
  const languages = [
    { id: "device", label: t("languageDevice"), icon: "languages" },
    { id: "en", label: t("english") },
    { id: "es", label: t("spanish") },
    { id: "ca", label: t("catalan") },
  ] as const;
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("appearance")}</h2>
          <Choice
            label={t("theme")}
            items={themes}
            value={preferences.themeChoice}
            onChange={(id) => {
              preferences.setTheme(id as ThemeChoice);
            }}
          />
          <Choice
            label={t("language")}
            items={languages}
            value={preferences.languageChoice}
            onChange={(id) => {
              preferences.setLanguage(id as LanguageChoice);
            }}
          />
          <p className="page__note">{t("deviceNote")}</p>
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("devices")}</h2>
          <p className="page__note">{t("devicesText")}</p>
          <Link to="/connect" className="ui-button ui-button--secondary ui-button--md">
            <Icon name="smartphone" size={20} />
            <span className="ui-button__text">{t("openOnDevice")}</span>
          </Link>
          <DevicesList />
        </div>
      </Card>
      <Card>
        <div className="stack">
          <h2 className="page__heading">{t("notifications")}</h2>
          <NotificationsSwitch />
        </div>
      </Card>
      <BackupsSummary />
      <ComputerSettings />
    </section>
  );
}

// The settings feature will hold everything from the setup. For now: theme and language.
export const feature: WebFeature = {
  id: "settings",
  path: "/settings",
  Page: SettingsPage,
  nav: { label: text(messages, "nav"), icon: "settings", order: 90 },
};
