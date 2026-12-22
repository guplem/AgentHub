import { expect, test } from "bun:test";
import { cleanCode, markAfter, markAt } from "../../../../../src/web/features/remote/code.ts";

test("a code is the same with spaces, marks or small letters, also when it is pasted", () => {
  expect(cleanCode("ab3d")).toBe("AB3D");
  expect(cleanCode(" AB-3D\n")).toBe("AB3D");
  expect(cleanCode("Your code: ")).toBe("YOUR");
  expect(cleanCode("AB3DX")).toBe("AB3D");
  expect(cleanCode("")).toBe("");
});

test("a press or an arrow marks one letter, and never leaves the code", () => {
  expect(markAt("ABCD", 1)).toEqual([1, 2]);
  expect(markAt("ABCD", -1)).toEqual([0, 1]);
  expect(markAt("ABCD", 9)).toEqual([4, 4]);
  expect(markAt("AB", 3)).toEqual([2, 2]);
  expect(markAt("", 0)).toEqual([0, 0]);
});

test("the next key replaces a letter of a whole code, and fills the gap after a delete", () => {
  expect(markAfter("ABCD", 2)).toEqual([2, 3]);
  expect(markAfter("ABCD", 4)).toEqual([4, 4]);
  expect(markAfter("ABD", 2)).toEqual([2, 2]);
});
