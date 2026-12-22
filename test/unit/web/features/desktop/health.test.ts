import { expect, test } from "bun:test";
import type { UpdatesStatus } from "../../../../../src/shared/updates.ts";
import { computerProblems } from "../../../../../src/web/features/desktop/health.ts";

const now = Date.parse("2026-12-21T10:00:00.000Z");
const updates: UpdatesStatus = {
  current: "1.2.3",
  unavailable: null,
  auto: true,
  phase: "idle",
  latest: null,
  available: false,
  failedAt: null,
  lastCheckAt: null,
  failingSince: null,
};
const ids = (...args: Parameters<typeof computerProblems>): string[] =>
  computerProblems(...args).map((problem) => problem.id);

test("nothing is broken before the answers come, nor when all is well", () => {
  expect(ids(undefined, undefined, now)).toEqual([]);
  expect(
    ids({ keepAwake: false, keepAwakeAvailable: false, startsWithComputer: null }, updates, now),
  ).toEqual([]);
});

test("a computer that cannot stay awake, and updates that fail for a day, need the person", () => {
  expect(ids({ keepAwake: true, keepAwakeAvailable: false, startsWithComputer: null }, updates, now)).toEqual(
    ["desktop.awake"],
  );
  const failing = { ...updates, failingSince: "2026-12-20T09:00:00.000Z" };
  expect(ids(undefined, failing, now)).toEqual(["desktop.updates"]);
  // A new try does not hide it. With automatic updates off, nothing tries any more.
  expect(ids(undefined, { ...failing, phase: "checking" }, now)).toEqual(["desktop.updates"]);
  expect(ids(undefined, { ...failing, auto: false }, now)).toEqual([]);
});
