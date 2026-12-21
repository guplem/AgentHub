import { languages, type Language } from "./define.ts";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (languages as readonly string[]).includes(value);
}

// The stored choice, if any, else the first device language that Agent Hub speaks, else English.
export function pickLanguage(device: readonly string[], stored: string | null): Language {
  if (isLanguage(stored)) return stored;
  for (const tag of device) {
    const primary = tag.toLowerCase().split("-")[0];
    if (isLanguage(primary)) return primary;
  }
  return "en";
}
