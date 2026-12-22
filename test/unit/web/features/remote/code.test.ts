import { expect, test } from "bun:test";
import { cleanCode } from "../../../../../src/web/features/remote/code.ts";

test("a code is the same with spaces, marks or small letters, also when it is pasted", () => {
  expect(cleanCode("ab3d")).toBe("AB3D");
  expect(cleanCode(" AB-3D\n")).toBe("AB3D");
  expect(cleanCode("Your code: ")).toBe("YOUR");
  expect(cleanCode("AB3DX")).toBe("AB3D");
  expect(cleanCode("")).toBe("");
});
