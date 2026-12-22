import { expect, test } from "bun:test";
import { nameKey } from "../../../../src/server/platform/same-name.ts";

test("two names of one file give the same key", () => {
  expect(nameKey("Class/A.md", "win32")).toBe(nameKey("class/a.md", "win32"));
  expect(nameKey("CAF\u00c9", "darwin")).toBe(nameKey("cafe\u0301", "darwin"));
});

test("Linux keeps names that differ apart", () => {
  expect(nameKey("A.md", "linux")).not.toBe(nameKey("a.md", "linux"));
  expect(nameKey("caf\u00e9", "linux")).not.toBe(nameKey("cafe\u0301", "linux"));
});
