import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { texts } from "../../../site/texts/index.ts";
import { languages, placeholders } from "../../../src/web/app/i18n/define.ts";

const keys = Object.keys(texts.en).sort();

for (const language of languages) {
  test(`"${language}" has every text, with the same placeholders`, () => {
    expect(Object.keys(texts[language]).sort()).toEqual(keys);
    for (const [key, text] of Object.entries(texts[language])) {
      expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
      expect({ key, placeholders: placeholders(text) }).toEqual({
        key,
        placeholders: placeholders((texts.en as Record<string, string>)[key] ?? ""),
      });
    }
  });

  // The page loads only the Latin part of Nunito. A letter outside it would show in another font.
  test(`"${language}" stays inside the letters of the font that the page loads`, () => {
    const outside = Object.entries(texts[language]).flatMap(([key, text]) =>
      (text.match(/[^ -\u00ff\u0152\u0153\u2000-\u206f\u20ac\u2122]/gu) ?? []).map(
        (letter) => `${key}: ${letter}`,
      ),
    );
    expect(outside).toEqual([]);
  });

  test(`"${language}" has a title and a description that a search page shows whole`, () => {
    expect(texts[language].metaTitle.length).toBeLessThanOrEqual(65);
    expect(texts[language].metaDescription.length).toBeLessThanOrEqual(165);
  });
}

test("the parts of the texts never use a key twice", async () => {
  const folder = join(import.meta.dir, "../../../site/texts/en");
  const all: string[] = [];
  for (const file of readdirSync(folder)) {
    const part = (await import(join(folder, file))) as Record<string, Record<string, string>>;
    all.push(...Object.values(part).flatMap((each) => Object.keys(each)));
  }
  expect(all.sort()).toEqual(keys);
});
