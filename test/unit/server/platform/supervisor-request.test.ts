import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  clearSupervisorRequest,
  sendSupervisorRequest,
  takeSupervisorRequest,
} from "../../../../src/server/platform/supervisor-request.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-request-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("a request is taken once", async () => {
  const file = join(home, "state", "supervisor-request.json");
  expect(takeSupervisorRequest(file)).toBeNull();
  await sendSupervisorRequest(file, "stop");
  expect(takeSupervisorRequest(file)).toBe("stop");
  expect(takeSupervisorRequest(file)).toBeNull();
  await sendSupervisorRequest(file, "restart");
  clearSupervisorRequest(file);
  expect(takeSupervisorRequest(file)).toBeNull();
});

test("a broken request is dropped", () => {
  const file = join(home, "supervisor-request.json");
  writeFileSync(file, "{ nonsense");
  expect(takeSupervisorRequest(file)).toBeNull();
  writeFileSync(file, JSON.stringify({ action: "dance", at: "now" }));
  expect(takeSupervisorRequest(file)).toBeNull();
});
