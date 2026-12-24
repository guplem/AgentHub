import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences, type LanguageChoice } from "../../app/preferences.tsx";
import type { ThemeChoice } from "../../app/theme.ts";
import { Card, Choice, Row } from "../../app/ui/index.ts";
import { lookKeys } from "./look.ts";
import { messages } from "./messages.ts";

export function LookRow({ to }: { readonly to: string }): ReactNode {
  const t = useT(messages);
  const { themeChoice, languageChoice } = usePreferences();
  const note = lookKeys(themeChoice, languageChoice)
    .map((key) => t(key))
    .join(" · ");
  return <Row area="look" to={to} icon="palette" title={t("look")} about={t("rowAbout")} note={note} />;
}

// Theme and language, which stay on this device.
export function LookSettings(): ReactNode {
  const t = useT(messages);
  const preferences = usePreferences();
  const themes = [
    { id: "system", label: t("asDevice"), icon: "monitor" },
    { id: "light", label: t("themeLight"), icon: "sun" },
    { id: "dark", label: t("themeDark"), icon: "moon" },
  ] as const;
  const languages = [
    { id: "device", label: t("asDevice"), icon: "languages" },
    { id: "en", label: t("english") },
    { id: "es", label: t("spanish") },
    { id: "ca", label: t("catalan") },
  ] as const;
  return (
    <Card>
      <div className="stack">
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
