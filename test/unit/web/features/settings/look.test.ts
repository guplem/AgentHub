import { expect, test } from "bun:test";
import { lookKeys } from "../../../../../src/web/features/settings/look.ts";

test("the row says only what the person chose, and else that all follows the device", () => {
  expect(lookKeys("system", "device")).toEqual(["asDevice"]);
  expect(lookKeys("dark", "device")).toEqual(["themeDark"]);
  expect(lookKeys("system", "ca")).toEqual(["catalan"]);
  expect(lookKeys("light", "es")).toEqual(["themeLight", "spanish"]);
});
