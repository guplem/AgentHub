import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Language } from "./i18n/define.ts";
import { isLanguage, pickLanguage } from "./i18n/language.ts";
import { parseThemeChoice, resolveTheme, type Theme, type ThemeChoice } from "./theme.ts";

// The person's choices for this browser. They stay in localStorage, never on the server, so each
// device keeps its own.
const languageKey = "agenthub.language";
const themeKey = "agenthub.theme";
const darkQuery = "(prefers-color-scheme: dark)";

export type LanguageChoice = Language | "device";

interface Preferences {
  readonly language: Language;
  readonly languageChoice: LanguageChoice;
  readonly setLanguage: (choice: LanguageChoice) => void;
  readonly theme: Theme;
  readonly themeChoice: ThemeChoice;
  readonly setTheme: (choice: ThemeChoice) => void;
}

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // A browser that refuses storage keeps the choice for this visit only.
  }
}

function systemDark(): boolean {
  return typeof matchMedia === "function" && matchMedia(darkQuery).matches;
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
}

// Sets the theme before the first render, so the page never flashes the wrong colours.
export function applyStoredTheme(): void {
  applyTheme(resolveTheme(parseThemeChoice(stored(themeKey)), systemDark()));
}

const PreferencesContext = createContext<Preferences | null>(null);

export function PreferencesProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [languageChoice, setLanguageChoice] = useState<LanguageChoice>(() => {
    const value = stored(languageKey);
    return isLanguage(value) ? value : "device";
  });
  const [device, setDevice] = useState<readonly string[]>(() => navigator.languages);
  const [themeChoice, setThemeChoice] = useState(() => parseThemeChoice(stored(themeKey)));
  const [dark, setDark] = useState(systemDark);

  useEffect(() => {
    const onLanguages = (): void => {
      setDevice(navigator.languages);
    };
    addEventListener("languagechange", onLanguages);
    const query = typeof matchMedia === "function" ? matchMedia(darkQuery) : null;
    const onScheme = (event: MediaQueryListEvent): void => {
      setDark(event.matches);
    };
    query?.addEventListener("change", onScheme);
    return () => {
      removeEventListener("languagechange", onLanguages);
      query?.removeEventListener("change", onScheme);
    };
  }, []);

  const language = pickLanguage(device, languageChoice === "device" ? null : languageChoice);
  const theme = resolveTheme(themeChoice, dark);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setLanguage = useCallback((choice: LanguageChoice) => {
    store(languageKey, choice === "device" ? null : choice);
    setLanguageChoice(choice);
  }, []);
  const setTheme = useCallback((choice: ThemeChoice) => {
    store(themeKey, choice === "system" ? null : choice);
    setThemeChoice(choice);
  }, []);

  const value = useMemo(
    () => ({ language, languageChoice, setLanguage, theme, themeChoice, setTheme }),
    [language, languageChoice, setLanguage, theme, themeChoice, setTheme],
  );
  return <PreferencesContext value={value}>{children}</PreferencesContext>;
}

export function usePreferences(): Preferences {
  const value = useContext(PreferencesContext);
  if (value === null) throw new Error("usePreferences needs a PreferencesProvider");
  return value;
}
