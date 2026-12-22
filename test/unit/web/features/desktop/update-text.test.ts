import { expect, test } from "bun:test";
import { checkOutcome, updateLine } from "../../../../../src/web/features/desktop/update-text.ts";
import type { UpdatesStatus } from "../../../../../src/shared/updates.ts";

const now = Date.parse("2026-12-21T10:00:00.000Z");
const base: UpdatesStatus = {
  current: "1.2.3",
  unavailable: null,
  auto: true,
  phase: "idle",
  latest: null,
  lastCheckAt: null,
  failingSince: null,
  available: false,
  failedAt: null,
};

test("each phase has its line", () => {
  expect(updateLine({ ...base, phase: "waiting", latest: "1.2.4" }, now)).toBe("waiting");
  expect(updateLine({ ...base, phase: "restart_needed" }, now)).toBe("restartNeeded");
  expect(updateLine({ ...base, unavailable: "development" }, now)).toBe("development");
  expect(updateLine({ ...base, latest: "1.2.3" }, now)).toBe("upToDate");
  expect(updateLine({ ...base, latest: "1.2.4", available: true }, now)).toBe("available");
  expect(updateLine(base, now)).toBeNull();
});

test("a failure shows only after a day", () => {
  expect(updateLine({ ...base, failingSince: "2026-12-21T02:00:00.000Z" }, now)).toBeNull();
  expect(updateLine({ ...base, failingSince: "2026-12-20T09:00:00.000Z" }, now)).toBe("failing");
});

test("a check that the person asked for always says what it found", () => {
  const before = "2026-12-21T09:00:00.000Z";
  const done = { ...base, lastCheckAt: "2026-12-21T10:00:00.000Z" };
  expect(checkOutcome({ ...base, lastCheckAt: before, phase: "checking" }, before)).toBe("looking");
  expect(checkOutcome({ ...base, lastCheckAt: before }, before)).toBe("looking");
  expect(checkOutcome({ ...done, latest: "1.2.3" }, before)).toBe("newest");
  // A short failure is no problem of the page, but the person asked.
  const failing = { ...done, failingSince: "2026-12-21T10:00:00.000Z", available: true };
  expect(checkOutcome({ ...failing, failedAt: "check" }, before)).toBe("failed");
  expect(checkOutcome({ ...failing, failedAt: "install" }, before, true)).toBe("installFailed");
  // This press installed nothing: the line of the updates offers the version.
  expect(checkOutcome({ ...failing, failedAt: "install" }, before, false)).toBeNull();
  // It is installed, so Agent Hub looks no more.
  expect(checkOutcome({ ...base, lastCheckAt: before, phase: "restart_needed" }, before)).toBeNull();
  // The line of the updates tells the rest: a new version waits, or installs.
  expect(checkOutcome({ ...done, latest: "1.2.4", available: true }, before)).toBeNull();
  expect(checkOutcome({ ...done, latest: "1.2.4", phase: "installing" }, before)).toBeNull();
});

test("with automatic updates off, a version that can be installed is offered, also after failures", () => {
  const old = { ...base, latest: "1.2.4", available: true, failingSince: "2026-12-01T00:00:00.000Z" };
  expect(updateLine({ ...old, auto: false }, now)).toBe("available");
  expect(updateLine(old, now)).toBe("failing");
});
