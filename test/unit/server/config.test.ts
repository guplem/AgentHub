import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError, readConfig } from "../../../src/server/config.ts";
import { storePort } from "../../../src/server/platform/port.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-config-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("with nothing stored, the port is the default 7460", () => {
  expect(readConfig({ AGENTHUB_HOME: home })).toEqual({ home, port: 7460, portSource: "default" });
});

test("a stored port replaces the default", async () => {
  await storePort(join(home, "state", "port.json"), 7463);
  expect(readConfig({ AGENTHUB_HOME: home })).toMatchObject({ port: 7463, portSource: "stored" });
});

test("AGENTHUB_PORT wins over a stored port", async () => {
  await storePort(join(home, "state", "port.json"), 7463);
  expect(readConfig({ AGENTHUB_HOME: home, AGENTHUB_PORT: "9000" })).toMatchObject({
    port: 9000,
    portSource: "env",
  });
});

test("a bad AGENTHUB_PORT is a configuration error", () => {
  expect(() => readConfig({ AGENTHUB_HOME: home, AGENTHUB_PORT: "abc" })).toThrow(ConfigError);
});
