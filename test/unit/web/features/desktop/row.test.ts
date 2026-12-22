import { expect, test } from "bun:test";
import { computerRowKeys } from "../../../../../src/web/features/desktop/row.ts";

const settings = { startsWithComputer: true, keepAwake: false, keepAwakeAvailable: true };

test("the line of this computer tells how it starts, and whether it stays awake", () => {
  expect(computerRowKeys(settings, null)).toEqual(["rowStarts"]);
  expect(computerRowKeys({ ...settings, startsWithComputer: false }, null)).toEqual(["rowByHand"]);
  expect(computerRowKeys({ ...settings, startsWithComputer: null }, null)).toEqual(["rowOther"]);
  expect(computerRowKeys({ ...settings, keepAwake: true }, null)).toEqual(["rowStarts", "rowAwake"]);
});

test("it never says awake when Agent Hub cannot keep the computer awake", () => {
  const asleep = { ...settings, keepAwake: true, keepAwakeAvailable: false };
  expect(computerRowKeys(asleep, null)).toEqual(["rowAsleep"]);
});

test("a new version that waits for the person, and a failure, come first", () => {
  expect(computerRowKeys(settings, "available")).toEqual(["rowUpdate"]);
  expect(computerRowKeys(settings, "failing")).toEqual(["rowNoUpdate"]);
  expect(computerRowKeys(settings, "upToDate")).toEqual(["rowStarts"]);
  expect(computerRowKeys(undefined, null)).toEqual([]);
});
