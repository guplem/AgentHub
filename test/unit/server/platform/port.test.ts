import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isPortFree, nextFreePort, readStoredPort, storePort } from "../../../../src/server/platform/port.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-port-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("a port that a server holds is not free, and is free again once it stops", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = blocker.port ?? 0;
  expect(isPortFree(port)).toBe(false);
  await blocker.stop(true);
  expect(isPortFree(port)).toBe(true);
});

test("the next free port is the first one from the start that is free", () => {
  expect(nextFreePort(7460, () => true)).toBe(7460);
  expect(nextFreePort(7460, (port) => port > 7462)).toBe(7463);
  expect(nextFreePort(7460, () => false)).toBeNull();
});

test("a stored port is read back; a missing or broken file gives none", async () => {
  const file = join(home, "state", "port.json");
  expect(readStoredPort(file)).toBeNull();
  await storePort(file, 7461);
  expect(readStoredPort(file)).toBe(7461);
  writeFileSync(file, "{ broken");
  expect(readStoredPort(file)).toBeNull();
  writeFileSync(file, JSON.stringify({ port: 70000 }));
  expect(readStoredPort(file)).toBeNull();
});
