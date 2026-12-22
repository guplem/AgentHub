import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { followSystemTheme } from "../../../site/lib/theme-css.ts";

const tokens = readFileSync(join(import.meta.dir, "../../../src/web/app/styles/tokens.css"), "utf8");

test("the dark tokens of the app apply when the system is dark, with no script", () => {
  const css = followSystemTheme(tokens);
  expect(css).toContain("@media (prefers-color-scheme: dark)");
  expect(css).not.toContain("[data-theme");
  const dark = css.slice(css.indexOf("@media"));
  expect(dark).toContain("--bg: #111816");
  expect(css.slice(0, css.indexOf("@media"))).toContain("--bg: #e9f0ee");
});

test("tokens of another shape stop the build", () => {
  expect(() => followSystemTheme(":root { --bg: red; }")).toThrow("dark");
});

test("the compact scale of the app stays out of the site", () => {
  expect(tokens).toContain("(pointer: fine)");
  const css = followSystemTheme(tokens);
  expect(css).not.toContain("pointer");
  expect(css).not.toContain("--control-height: 36px");
  expect(css).toContain("--control-height: 48px");
});
