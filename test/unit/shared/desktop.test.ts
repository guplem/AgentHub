import { describe, expect, test } from "bun:test";
import { DesktopStatus } from "../../../src/shared/desktop.ts";

const base = {
  app: "agenthub",
  version: "1.0.0",
  port: 7460,
  supervised: true,
  pid: 1,
  startedAt: "2026-01-01T00:00:00.000Z",
};

describe("DesktopStatus", () => {
  test("keeps a known activity", () => {
    expect(DesktopStatus.parse({ ...base, activity: "needs_you" }).activity).toBe("needs_you");
  });

  test("an unknown activity parses as working", () => {
    expect(DesktopStatus.parse({ ...base, activity: "dancing" }).activity).toBe("working");
  });
});
