import { expect, test } from "bun:test";
import { join } from "node:path";
import { languages, placeholders, type Catalogue } from "../../src/web/app/i18n/define.ts";

// Every `messages.ts` and `*-messages.ts` in the web app holds catalogues. Each catalogue must have the same keys in
// every language, no empty text, and the same placeholders in every language.
const root = join(import.meta.dir, "..", "..");
const files = [...new Bun.Glob("src/web/**/*messages.ts").scanSync({ cwd: root })].sort();

function isCatalogue(value: unknown): value is Catalogue<string> {
  return (
    typeof value === "object" &&
    value !== null &&
    languages.every((language) => typeof (value as Record<string, unknown>)[language] === "object")
  );
}

test("the web app has catalogues", () => {
  expect(files.length).toBeGreaterThan(0);
});

for (const file of files) {
  test(`${file}: every language has every key, with the same placeholders`, async () => {
    const module = (await import(join(root, file))) as Record<string, unknown>;
    const catalogues = Object.values(module).filter(isCatalogue);
    expect(catalogues.length).toBeGreaterThan(0);
    for (const catalogue of catalogues) {
      const keys = Object.keys(catalogue.en).sort();
      for (const language of languages) {
        expect(Object.keys(catalogue[language]).sort()).toEqual(keys);
        for (const key of keys) {
          const text = catalogue[language][key] ?? "";
          expect(text.trim()).not.toBe("");
          expect({ key, language, placeholders: placeholders(text) }).toEqual({
            key,
            language,
            placeholders: placeholders(catalogue.en[key] ?? ""),
          });
        }
      }
    }
  });
}
