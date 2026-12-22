import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  clearSupervisorRequests,
  isParked,
  markParked,
  requestReader,
  sendSupervisorRequest,
} from "../../../../src/server/platform/supervisor-request.ts";

let folder = "";
beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), "agenthub-request-")), "requests");
});
afterEach(() => {
  rmSync(join(folder, ".."), { recursive: true, force: true });
});

test("requests are read once each, in the order they came", async () => {
  const reader = requestReader(folder);
  expect(reader.take()).toEqual([]);
  await sendSupervisorRequest(folder, "restart", new Date(1_000));
  await sendSupervisorRequest(folder, "stop", new Date(2_000));
  expect(reader.take()).toEqual(["restart", "stop"]);
  expect(reader.take()).toEqual([]);
});

test("a broken request is dropped, and a clear removes the old ones", async () => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "1-broken.json"), "{ nonsense");
  await sendSupervisorRequest(folder, "stop");
  clearSupervisorRequests(folder);
  expect(requestReader(folder).take()).toEqual([]);
  writeFileSync(join(folder, "2-odd.json"), JSON.stringify({ action: "dance", at: "now" }));
  expect(requestReader(folder).take()).toEqual([]);
});

test("a request that cannot be read yet counts once it can", () => {
  const path = join(folder, "1-held.json");
  // A folder in its place refuses the read, as a file does that Windows holds for a moment.
  mkdirSync(join(path, "inside"), { recursive: true });
  const reader = requestReader(folder);
  expect(reader.take()).toEqual([]);
  rmSync(path, { recursive: true });
  writeFileSync(path, JSON.stringify({ action: "stop", at: "now" }));
  expect(reader.take()).toEqual(["stop"]);
  expect(reader.take()).toEqual([]);
});

test("the parked mark comes and goes", () => {
  expect(isParked(folder)).toBe(false);
  markParked(folder, true);
  expect(isParked(folder)).toBe(true);
  markParked(folder, false);
  expect(isParked(folder)).toBe(false);
});
