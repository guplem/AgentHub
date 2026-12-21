// The texts that the command line and the tray show to a person, in English, Spanish and Catalan,
// in the language of the system. The web app has its own catalogues in `src/web`.
import type { Env } from "../config.ts";

export const languages = ["en", "es", "ca"] as const;
export type Language = (typeof languages)[number];

export type Catalogue<K extends string> = Readonly<Record<Language, Readonly<Record<K, string>>>>;

// TypeScript refuses a Spanish or Catalan catalogue that misses a key of the English one.
export function defineMessages<const E extends Record<string, string>>(catalogue: {
  readonly en: E;
  readonly es: { readonly [K in keyof E]: string };
  readonly ca: { readonly [K in keyof E]: string };
}): Catalogue<keyof E & string> {
  return catalogue;
}

export function translate<K extends string>(
  catalogue: Catalogue<K>,
  language: Language,
  key: K,
  values: Readonly<Record<string, string | number>> = {},
): string {
  return catalogue[language][key].replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = values[name];
    return value === undefined ? whole : String(value);
  });
}

function languageOf(tag: string | undefined): Language | null {
  const primary = (tag ?? "").toLowerCase().split(/[-_.@:]/)[0] ?? "";
  return (languages as readonly string[]).includes(primary) ? (primary as Language) : null;
}

// AGENTHUB_LANG (the install script sets it from Windows), then the usual variables of Linux,
// then the locale of the runtime, else English.
export function systemLanguage(
  env: Env,
  runtimeLocale: string = Intl.DateTimeFormat().resolvedOptions().locale,
): Language {
  for (const name of ["AGENTHUB_LANG", "LC_ALL", "LC_MESSAGES", "LANG"]) {
    const value = env[name];
    if (value !== undefined && value !== "") return languageOf(value) ?? "en";
  }
  return languageOf(runtimeLocale) ?? "en";
}
