import type { ComponentType, ReactNode } from "react";
import type { HealthProblem, WebFeature } from "../../app/feature.ts";
import { brokenAreas } from "../../app/health-list.ts";
import { useProblems } from "../../app/health.tsx";
import { HelpLink } from "../../app/help.tsx";
import { text, useT } from "../../app/i18n/index.ts";
import { usePreferences, type LanguageChoice } from "../../app/preferences.tsx";
import type { ThemeChoice } from "../../app/theme.ts";
import { Link } from "../../app/router.tsx";
import { Card, Choice, Icon } from "../../app/ui/index.ts";
import { BackupsSummary } from "../backups/index.tsx";
import { ComputerSettings } from "../desktop/index.tsx";
import { EnginesSummary } from "../engines/index.tsx";
import { DevicesList, NotificationsSwitch } from "../remote/index.tsx";
import { SetupCard } from "../setup/index.tsx";
import { messages } from "./messages.ts";
import { Problems } from "./Problems.tsx";
import "./settings.css";

// Theme and language, which stay on this device.
function Appearance(): ReactNode {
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
  );
}

function Devices(): ReactNode {
  const t = useT(messages);
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("devices")}</h2>
        <p className="page__note">{t("devicesText")}</p>
        <Link to="/connect" className="ui-button ui-button--secondary ui-button--md">
          <Icon name="smartphone" size={20} />
          <span className="ui-button__text">{t("openOnDevice")}</span>
        </Link>
        <DevicesList />
        <NotificationsSwitch />
      </div>
    </Card>
  );
}

const areas = [
  { id: "ai", Panel: EnginesSummary },
  { id: "devices", Panel: Devices },
  { id: "backups", Panel: BackupsSummary },
  { id: "computer", Panel: () => <ComputerSettings problems={false} /> },
] as const satisfies readonly { readonly id: HealthProblem["area"]; readonly Panel: ComponentType }[];

// Everything from the setup, changeable: what is broken first, then one card for each area.
function SettingsPage(): ReactNode {
  const t = useT(messages);
  const problems = useProblems();
  const broken = brokenAreas(problems);
  return (
    <section className="page">
      <h1 className="page__title">{t("title")}</h1>
      <Problems problems={problems} />
      {problems.length > 0 && <HelpLink topic="red" />}
      {areas.map(({ id, Panel }) => (
        <div key={id} className="settings-area" data-area={id} data-broken={broken.has(id)}>
          <Panel />
        </div>
      ))}
      <Appearance />
      <SetupCard />
    </section>
  );
}

export const feature: WebFeature = {
  id: "settings",
  path: "/settings",
  Page: SettingsPage,
  nav: {
    label: text(messages, "nav"),
    icon: "settings",
    order: 90,
    useAlert: () => useProblems().length > 0,
  },
};
