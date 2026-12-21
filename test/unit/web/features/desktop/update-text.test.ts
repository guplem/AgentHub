import { expect, test } from "bun:test";
import { updateLine } from "../../../../../src/web/features/desktop/update-text.ts";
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
};

test("each phase has its line", () => {
  expect(updateLine({ ...base, phase: "waiting", latest: "1.2.4" }, now)).toBe("waiting");
  expect(updateLine({ ...base, phase: "restart_needed" }, now)).toBe("restartNeeded");
  expect(updateLine({ ...base, unavailable: "development" }, now)).toBe("development");
  expect(updateLine({ ...base, latest: "1.2.3" }, now)).toBe("upToDate");
  expect(updateLine(base, now)).toBeNull();
});

test("a failure shows only after a day", () => {
  expect(updateLine({ ...base, failingSince: "2026-12-21T02:00:00.000Z" }, now)).toBeNull();
  expect(updateLine({ ...base, failingSince: "2026-12-20T09:00:00.000Z" }, now)).toBe("failing");
});
