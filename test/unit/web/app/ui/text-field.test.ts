import { expect, test } from "bun:test";
import { lettersLeft } from "../../../../../src/web/app/ui/TextField.tsx";

test("a field says how many letters are left only near its limit", () => {
  expect(lettersLeft("a".repeat(59), 80)).toBeNull();
  expect(lettersLeft("a".repeat(60), 80)).toBe(20);
  expect(lettersLeft("a".repeat(80), 80)).toBe(0);
  expect(lettersLeft("abcd", 20)).toBeNull();
  expect(lettersLeft("a".repeat(500), undefined)).toBeNull();
  expect(lettersLeft(undefined, 80)).toBeNull();
});
