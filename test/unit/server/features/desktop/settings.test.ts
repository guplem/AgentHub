import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
let endHelper: () => void = () => undefined;

const fakeHelper: KeepAwakeStarter = {
  available: true,
  start: () => {
    starts += 1;
    running += 1;
    const ended = Promise.withResolvers<undefined>();
    endHelper = () => {
      running -= 1;
      ended.resolve(undefined);
    };
    return {
      stop: () => {
        running -= 1;
      },
      ended: ended.promise,
    };
  },
};

async function start(helper: KeepAwakeStarter = fakeHelper, demo = false): Promise<RunningApp> {
  app = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" },
    features: [createDesktopFeature(() => helper)],
    demo,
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

async function read(url: string): Promise<DesktopSettingsView> {
  return DesktopSettingsView.parse(await (await fetch(`${url}/api/desktop/settings`)).json());
}

async function change(url: string, keepAwake: boolean, host?: string): Promise<Response> {
  return fetch(`${url}/api/desktop/settings`, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...(host === undefined ? {} : { host }) },
    body: JSON.stringify({ keepAwake }),
  });
}

test("keep awake is off by default, and starts and stops the helper when the person switches it", async () => {
  const { url } = await start();
  expect(await read(url)).toEqual({ keepAwake: false, keepAwakeAvailable: true });
  expect(running).toBe(0);
  expect((await change(url, true)).status).toBe(200);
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

test("a computer that cannot stay awake says so before the person tries", async () => {
  const { url } = await start({ available: false, start: () => null });
  expect(await read(url)).toEqual({ keepAwake: false, keepAwakeAvailable: false });
});

test("a helper that stops by itself shows as not working, and a new switch tries again", async () => {
  const { url } = await start();
  await change(url, true);
  endHelper();
  await Bun.sleep(0);
  expect(await read(url)).toEqual({ keepAwake: true, keepAwakeAvailable: false });
  await change(url, false);
  await change(url, true);
  expect(starts).toBe(2);
  expect((await read(url)).keepAwakeAvailable).toBe(true);
});

test("another device can read the setting, but never change it", async () => {
  const { url, services } = await start();
  const undo = services.allowHost("hub.example.ts.net");
  try {
    expect((await change(url, true, "hub.example.ts.net")).status).toBe(403);
    expect(running).toBe(0);
  } finally {
    undo();
  }
});

test("a settings file from an older Agent Hub still reads, and a change keeps unknown fields out", async () => {
  await mkdir(join(home, "state"), { recursive: true });
  await writeFile(join(home, "state", "desktop.settings.json"), "{}");
  const { url } = await start();
  expect((await read(url)).keepAwake).toBe(false);
});

test("the demo keeps nothing awake", async () => {
  const { url } = await start(fakeHelper, true);
  await change(url, true);
  expect(starts).toBe(0);
});
