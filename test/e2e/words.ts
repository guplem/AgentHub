// The app's own texts in the language of the page, so a screen or a spec works in the three languages.
import type { Page } from "@playwright/test";
import { languages, translate, type Catalogue, type Values } from "../../src/web/app/i18n/define.ts";

export type Words<K extends string> = (key: K, values?: Values) => string;

export async function wordsOf<K extends string>(page: Page, catalogue: Catalogue<K>): Promise<Words<K>> {
  const device = await page.evaluate(() => navigator.language.slice(0, 2));
  const language = languages.find((each) => each === device) ?? "en";
  return (key, values) => translate(catalogue, language, key, values);
}
