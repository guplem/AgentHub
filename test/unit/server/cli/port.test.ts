import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStoredPort, storePort } from "../../../../src/server/platform/port.ts";
import { cli, runningUrl, startCli } from "./harness.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-portcmd-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

// A launch of the supervisor that fails at once, so a test never starts a real one.
const noLaunch = { platform: "linux" as const, self: ["agenthub"], spawn: () => Promise.resolve(1) };

const portFile = (): string => join(home, "state", "port.json");

test("port shows the port and its address", async () => {
  const { code, out } = await cli(["port"], { AGENTHUB_HOME: home });
  expect(code).toBe(0);
  expect(out).toContain("port 7460. Its address is http://127.0.0.1:7460");
});

test("port next stores the next free port after the current one", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const taken = blocker.port ?? 0;
  await storePort(portFile(), taken);
  const { out } = await cli(["port", "next"], { AGENTHUB_HOME: home }, noLaunch);
  await blocker.stop(true);
  const stored = readStoredPort(portFile());
  expect(stored).toBeGreaterThan(taken);
  expect(out).toContain(`http://127.0.0.1:${String(stored)}`);
});

test("port <number> refuses a port that another program uses", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const taken = blocker.port ?? 0;
  const { code, err } = await cli(["port", String(taken)], { AGENTHUB_HOME: home });
  await blocker.stop(true);
  expect(code).toBe(1);
  expect(err).toContain(`Another program uses port ${String(taken)}`);
  expect(readStoredPort(portFile())).toBeNull();
});

test("port <number> refuses a number that is not a usable port", async () => {
  for (const bad of ["80", "70000", "abc"]) {
    const { code, err } = await cli(["port", bad], { AGENTHUB_HOME: home });
    expect(code).toBe(2);
    expect(err).toContain("agenthub port next");
  }
});

test("port changes nothing while AGENTHUB_PORT sets the port", async () => {
  const { code, err } = await cli(["port", "next"], { AGENTHUB_HOME: home, AGENTHUB_PORT: "9000" });
  expect(code).toBe(2);
  expect(err).toContain("AGENTHUB_PORT");
});

test("port next stops an Agent Hub that runs with no supervisor, then starts it on the new port", async () => {
  const run = startCli(["run"], { AGENTHUB_HOME: home, AGENTHUB_ENGINE: "fake", AGENTHUB_PORT: "" });
  await runningUrl(run).catch(() => "");
  const launched: (readonly string[])[] = [];
  const spawn = (command: readonly string[]): Promise<number> => {
    launched.push(command);
    return Promise.resolve(1);
  };
  await cli(["port", "next"], { AGENTHUB_HOME: home }, { platform: "linux", self: ["agenthub"], spawn });
  expect(await run.code).toBe(0);
  expect(launched).toEqual([["agenthub", "supervise"]]);
  expect(readStoredPort(portFile())).toBeGreaterThan(7460);
});

test("port <the same number> changes nothing and stops nothing", async () => {
  const { code, out } = await cli(["port", "7460"], { AGENTHUB_HOME: home });
  expect(code).toBe(0);
  expect(out).toContain("uses port 7460");
  expect(readStoredPort(portFile())).toBeNull();
});
