import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import type { ExitReason } from "../../../../../src/server/services.ts";
import { DesktopStatus } from "../../../../../src/shared/desktop.ts";

let home = "";
let app: RunningApp;
let exits: ExitReason[] = [];

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-desktop-"));
  exits = [];
  app = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" },
    build: { version: "1.2.3", sha: "" },
    onExitRequest: (reason) => exits.push(reason),
  });
});
afterEach(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

async function status(): Promise<DesktopStatus> {
  return DesktopStatus.parse(await (await fetch(`${app.url}/api/desktop/status`)).json());
}

test("the status names the version, the port and what Agent Hub is busy with", async () => {
  expect(await status()).toMatchObject({
    app: "agenthub",
    version: "1.2.3",
    port: app.port,
    activity: "idle",
    supervised: false,
  });
  const work = app.services.activity.mark("working");
  expect((await status()).activity).toBe("working");
  const question = app.services.activity.mark("needs_you");
  expect((await status()).activity).toBe("needs_you");
  question();
  work();
  expect((await status()).activity).toBe("idle");
});

test("quit and restart answer first, then ask the process to end", async () => {
  expect((await fetch(`${app.url}/api/desktop/quit`, { method: "POST" })).status).toBe(200);
  expect((await fetch(`${app.url}/api/desktop/restart`, { method: "POST" })).status).toBe(200);
  while (exits.length < 2) await Bun.sleep(10);
  expect(exits).toEqual(["quit", "restart"]);
});

test("another device never quits or restarts Agent Hub", async () => {
  const undo = app.services.allowHost("hub.example.ts.net");
  try {
    const remote = { headers: { host: "hub.example.ts.net" } };
    // A device that is not paired gets 401 from the remote feature; a paired one gets 403 here.
    for (const action of ["quit", "restart"]) {
      const response = await fetch(`${app.url}/api/desktop/${action}`, { method: "POST", ...remote });
      expect([401, 403]).toContain(response.status);
    }
    await Bun.sleep(150);
    expect(exits).toEqual([]);
  } finally {
    undo();
  }
});

test("the server counts as supervised only while its supervisor lives", async () => {
  const alive = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_SUPERVISED: String(process.pid) },
  });
  const gone = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_SUPERVISED: "999999999" },
  });
  try {
    const read = async (url: string): Promise<boolean> =>
      DesktopStatus.parse(await (await fetch(`${url}/api/desktop/status`)).json()).supervised;
    expect(await read(alive.url)).toBe(true);
    expect(await read(gone.url)).toBe(false);
  } finally {
    await alive.stop();
    await gone.stop();
  }
});
