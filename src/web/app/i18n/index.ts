import { useCallback } from "react";
import { usePreferences } from "../preferences.tsx";
import { translate, type Catalogue, type TextRef, type Values } from "./define.ts";

export { defineMessages, text, type Catalogue, type Language, type TextRef } from "./define.ts";

// Gives the texts of one catalogue in the person's language: `const t = useT(messages); t("title")`.
export function useT<K extends string>(catalogue: Catalogue<K>): (key: K, values?: Values) => string {
  const { language } = usePreferences();
  return useCallback((key, values) => translate(catalogue, language, key, values), [catalogue, language]);
}

export function useText(ref: TextRef): string {
  const { language } = usePreferences();
  return translate(ref.catalogue, language, ref.key);
}
