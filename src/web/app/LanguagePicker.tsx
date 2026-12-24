import type { ReactNode } from "react";
import { useT } from "./i18n/index.ts";
import { isLanguage } from "./i18n/language.ts";
import { messages } from "./messages.ts";
import { usePreferences } from "./preferences.tsx";
import { Icon } from "./ui/Icon.tsx";

// The language, on a page with no menu and so no way to the settings. The list is the one of the system,
// which every phone and computer shows in its own way.
export function LanguagePicker(): ReactNode {
  const t = useT(messages);
  const { language, setLanguage } = usePreferences();
  return (
    <label className="language-picker press">
      <Icon name="languages" size={18} />
      <select
        aria-label={t("language")}
        value={language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value);
        }}
      >
        <option value="en">{t("english")}</option>
        <option value="es">{t("spanish")}</option>
        <option value="ca">{t("catalan")}</option>
      </select>
      <Icon name="chevron-down" size={16} />
    </label>
  );
}
