import type { LanguageChoice } from "../../app/preferences.tsx";
import type { ThemeChoice } from "../../app/theme.ts";

const themes = { light: "themeLight", dark: "themeDark" } as const;
const languages = { en: "english", es: "spanish", ca: "catalan" } as const;

type LookKey = "asDevice" | (typeof themes)[keyof typeof themes] | (typeof languages)[keyof typeof languages];

// What the person chose for this device, as the keys of its words.
export function lookKeys(theme: ThemeChoice, language: LanguageChoice): readonly LookKey[] {
  const chosen: LookKey[] = [];
  if (theme !== "system") chosen.push(themes[theme]);
  if (language !== "device") chosen.push(languages[language]);
  return chosen.length === 0 ? ["asDevice"] : chosen;
}
