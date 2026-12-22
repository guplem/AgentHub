import { expect, test } from "bun:test";
import { freshSetup } from "../../../../../src/shared/setup.ts";
import { newerSetup } from "../../../../../src/web/features/setup/data.ts";

test("an answer that arrives late does not bring back an older state", () => {
  const newer = { ...freshSetup, revision: 5, part: "agent" as const };
  const older = { ...freshSetup, revision: 4 };
  expect(newerSetup(newer, older)).toBe(newer);
  expect(newerSetup(older, newer)).toBe(newer);
  expect(newerSetup(undefined, older)).toBe(older);
});
