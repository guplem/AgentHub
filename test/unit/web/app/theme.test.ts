import { expect, test } from "bun:test";
import { parseThemeChoice, resolveTheme } from "../../../../src/web/app/theme.ts";

test("the system theme applies unless the person chose one", () => {
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("system", false)).toBe("light");
  expect(resolveTheme("light", true)).toBe("light");
  expect(resolveTheme("dark", false)).toBe("dark");
});

test("a stored choice that is not a theme counts as system", () => {
  expect(parseThemeChoice("dark")).toBe("dark");
  expect(parseThemeChoice("purple")).toBe("system");
  expect(parseThemeChoice(null)).toBe("system");
});
