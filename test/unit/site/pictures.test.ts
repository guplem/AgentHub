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
