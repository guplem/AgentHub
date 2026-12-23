import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { links } from "../../../site/config.ts";
import { languages } from "../../../src/web/app/i18n/define.ts";

// The address that GitHub gives to a title.
const partOf = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .replaceAll(" ", "-");

test("the link to the guide opens the part of each system", () => {
  for (const language of languages) {
    const guide = readFileSync(join(import.meta.dir, `../../../docs/install/${language}.md`), "utf8");
    const parts = [...guide.matchAll(/^## (.+)$/gm)].map(([, title]) => partOf(title!));
    expect(links.installGuide(language, "windows")).toEndWith(`/${language}.md`);
    for (const system of ["linux", "mac"] as const) {
      const part = links.installGuide(language, system).split("#")[1] ?? "";
      expect(part).toStartWith(system);
      expect(parts).toContain(part);
    }
  }
});
