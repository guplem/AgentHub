import { expect, test } from "bun:test";
import { withPanelScript } from "../../../../../src/server/features/panels/panel-script.ts";

const script = '<script src="x.js"></script>';

test("the script goes after the doctype, also with comments before it, and else first", () => {
  expect(withPanelScript("<!-- a --> <!doctype html><p>", "x.js")).toBe(
    `<!-- a --> <!doctype html>${script}<p>`,
  );
  expect(withPanelScript("<p>", "x.js")).toBe(`${script}<p>`);
});

test("many comments with no doctype take no time", () => {
  const page = `${"<!-- a -->\n".repeat(2000)}<p>`;
  const before = performance.now();
  expect(withPanelScript(page, "x.js").startsWith(script)).toBe(true);
  expect(performance.now() - before).toBeLessThan(500);
});
