import type { ReactNode } from "react";
import { useT } from "./i18n/index.ts";
import { isLanguage } from "./i18n/language.ts";
import { messages } from "./messages.ts";
import { usePreferences } from "./preferences.tsx";
import { Select } from "./ui/Select.tsx";

// The language, on a page with no menu and so no way to the settings.
export function LanguagePicker(): ReactNode {
  const t = useT(messages);
  const { language, setLanguage } = usePreferences();
  return (
    <Select
      className="language-picker"
      icon="languages"
      align="end"
      label={t("language")}
      items={[
        { id: "en", label: t("english") },
        { id: "es", label: t("spanish") },
        { id: "ca", label: t("catalan") },
      ]}
      value={language}
      onChange={(id) => {
        if (isLanguage(id)) setLanguage(id);
      }}
    />
  );
}
