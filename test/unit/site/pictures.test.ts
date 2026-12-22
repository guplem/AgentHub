import { expect, test } from "bun:test";
import { pictureNames, pictureSvg } from "../../../site/lib/pictures.ts";
import { languages } from "../../../src/web/app/i18n/define.ts";

for (const name of pictureNames)
  for (const language of languages)
    test(`the picture ${name} speaks "${language}" and uses the colours of the page`, () => {
      const svg = pictureSvg(name, language);
      expect(svg).toStartWith("<svg");
      expect(svg).toContain("var(--");
      expect(svg).not.toContain("#E6F2F1");
      expect(svg).not.toContain("undefined");
    });

test("a picture in Spanish keeps no English sentence", () => {
  expect(pictureSvg("start-menu", "es")).not.toContain("Press the Windows key");
  expect(pictureSvg("start-menu", "es")).toContain("Pulsa la tecla Windows");
});

test("a picture of a Mac names its own key, and never Ctrl", () => {
  const keys = { en: "Command", es: "Comando", ca: "Ordre" };
  for (const language of languages)
    for (const name of ["spotlight", "terminal-paste"] as const) {
      expect(pictureSvg(name, language)).toContain(keys[language]);
      expect(pictureSvg(name, language)).not.toContain("Ctrl");
    }
});
