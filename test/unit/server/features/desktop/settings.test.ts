import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { createDesktopFeature } from "../../../../../src/server/features/desktop/index.ts";
import type { KeepAwakeStarter } from "../../../../../src/server/platform/keep-awake.ts";
import { DesktopSettingsView } from "../../../../../src/shared/desktop.ts";

let home = "";
let app: RunningApp | null = null;
let running = 0;
let starts = 0;

const fakeHelper: KeepAwakeStarter = () => {
  starts += 1;
  running += 1;
  return {
    stop: () => {
      running -= 1;
    },
  };
};

async function start(helper: KeepAwakeStarter = fakeHelper): Promise<RunningApp> {
  app = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" },
    features: [createDesktopFeature(() => helper)],
  });
  return app;
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-awake-"));
  running = 0;
  starts = 0;
});
afterEach(async () => {
  await app?.stop();
  app = null;
  await rm(home, { recursive: true, force: true });
});

async function change(url: string, keepAwake: boolean): Promise<DesktopSettingsView> {
  const response = await fetch(`${url}/api/desktop/settings`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ keepAwake }),
  });
  return DesktopSettingsView.parse(await response.json());
}

test("keep awake is off by default, and starts and stops the helper when the person switches it", async () => {
  const { url } = await start();
  const first = DesktopSettingsView.parse(await (await fetch(`${url}/api/desktop/settings`)).json());
  expect(first).toEqual({ keepAwake: false, keepAwakeAvailable: true });
  expect(running).toBe(0);
  expect((await change(url, true)).keepAwake).toBe(true);
  expect(running).toBe(1);
  await change(url, true);
  expect(starts).toBe(1);
  await change(url, false);
  expect(running).toBe(0);
});

test("a stored choice keeps the computer awake from the start, and the stop ends the helper", async () => {
  const first = await start();
  await change(first.url, true);
  await first.stop();
  app = null;
  expect(running).toBe(0);
  await start();
  expect(running).toBe(1);
});

test("a computer that cannot stay awake says so, and keeps the choice", async () => {
  const { url } = await start(() => null);
  const view = await change(url, true);
  expect(view).toEqual({ keepAwake: true, keepAwakeAvailable: false });
});
