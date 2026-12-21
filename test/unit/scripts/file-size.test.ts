import { expect, test } from "bun:test";
import { countLines, isChecked, oversized } from "../../../scripts/lib/file-size.ts";

test("code files are checked, tests and assets are not", () => {
  expect(isChecked("src/server/app.ts")).toBe(true);
  expect(isChecked("src/web/app/ui/ui.css")).toBe(true);
  expect(isChecked("scripts/build.ts")).toBe(true);
  expect(isChecked("test/unit/server/app.test.ts")).toBe(false);
  expect(isChecked("test/e2e/home.e2e.ts")).toBe(false);
  expect(isChecked("src/web/assets/icon.svg")).toBe(false);
  expect(isChecked("docs/product.md")).toBe(false);
});

test("a file over the limit is named with its line count", () => {
  const files = [
    { path: "src/a.ts", lines: 400 },
    { path: "src/b.ts", lines: 401 },
  ];
  expect(oversized(files, 400)).toEqual(["src/b.ts has 401 lines"]);
});

test("the final newline does not count as a line", () => {
  expect(countLines("a\nb\n")).toBe(2);
  expect(countLines("a\nb")).toBe(2);
  expect(countLines("")).toBe(0);
});
