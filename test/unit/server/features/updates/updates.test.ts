// The updates feature against a local release folder signed with a test key.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { createUpdatesFeature } from "../../../../../src/server/features/updates/index.ts";
import type { ExitReason } from "../../../../../src/server/services.ts";
import { releasePublicKey } from "../../../../../src/server/platform/release-key.ts";
import { UpdatesStatus } from "../../../../../src/shared/updates.ts";
import { testPublicKey, writeRelease } from "../../platform/release-fixture.ts";

let root = "";
let app: RunningApp | null = null;
let exits: ExitReason[] = [];
const asset = process.platform === "win32" ? "agenthub-windows-x64.exe" : `agenthub-linux-${process.arch}`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "agenthub-updates-"));
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin", "agenthub"), "old program");
  exits = [];
});
afterEach(async () => {
  await app?.stop();
  app = null;
  rmSync(root, { recursive: true, force: true });
});

async function start(version: string, env: Record<string, string> = {}): Promise<RunningApp> {
  app = await startApp({
    env: {
      AGENTHUB_HOME: join(root, "home"),
      AGENTHUB_PORT: "0",
      AGENTHUB_RELEASE_DIR: join(root, "release"),
      AGENTHUB_RELEASE_PUBLIC_KEY: testPublicKey,
      // This test process plays the supervisor.
      AGENTHUB_SUPERVISED: String(process.pid),
      ...env,
    },
    build: { version, sha: "" },
    features: [
      createUpdatesFeature({
        executablePath: join(root, "bin", "agenthub"),
        probe: (path) => Promise.resolve(readFileSync(path, "utf8") === "new program" ? "1.2.4" : null),
        tickMs: 60_000,
      }),
    ],
    onExitRequest: (reason) => exits.push(reason),
  });
  return app;
}

async function status(url: string): Promise<UpdatesStatus> {
  return UpdatesStatus.parse(await (await fetch(`${url}/api/updates/status`)).json());
}

// Asks for the update, then waits until it waits, restarts or ends, as the page does.
async function updateAndWait(url: string): Promise<UpdatesStatus> {
  await updateNow(url);
  for (;;) {
    const now = await status(url);
    if (now.phase !== "checking" && now.phase !== "installing") return now;
    await Bun.sleep(10);
  }
}

async function updateNow(url: string, host?: string): Promise<Response> {
  return fetch(`${url}/api/updates/now`, {
    method: "POST",
    ...(host === undefined ? {} : { headers: { host } }),
  });
}

test("update now installs a newer signed release, then asks the supervisor to restart", async () => {
  writeRelease(join(root, "release"), "1.2.4", { [asset]: "new program" });
  const { url } = await start("1.2.3");
  expect(await status(url)).toMatchObject({ current: "1.2.3", unavailable: null, auto: true, latest: null });
  const after = await updateAndWait(url);
  expect(after).toMatchObject({ latest: "1.2.4", phase: "restarting", failingSince: null });
  expect(readFileSync(join(root, "bin", "agenthub"), "utf8")).toBe("new program");
  expect(exits).toEqual(["restart"]);
});

test("while an agent works, the update waits, and nothing is replaced", async () => {
  writeRelease(join(root, "release"), "1.2.4", { [asset]: "new program" });
  const running = await start("1.2.3");
  const done = running.services.activity.mark("working");
  expect((await updateAndWait(running.url)).phase).toBe("waiting");
  expect(readFileSync(join(root, "bin", "agenthub"), "utf8")).toBe("old program");
  done();
});

test("a release signed with another key never installs, and the failure is dated", async () => {
  writeRelease(
    join(root, "release"),
    "1.2.4",
    { [asset]: "new program" },
    { signature: "bm90IGEgc2lnbmF0dXJl" },
  );
  const { url } = await start("1.2.3");
  const after = await updateAndWait(url);
  expect(after.failingSince).not.toBeNull();
  expect(readFileSync(join(root, "bin", "agenthub"), "utf8")).toBe("old program");
  expect(exits).toEqual([]);
});

test("a development copy and a copy with no key say why they do not update", async () => {
  expect((await status((await start("1.2.3-dev")).url)).unavailable).toBe("development");
  await app?.stop();
  app = await startApp({
    env: { AGENTHUB_HOME: join(root, "home"), AGENTHUB_PORT: "0" },
    build: { version: "1.2.3", sha: "" },
    features: [createUpdatesFeature()],
  });
  // Until the owner adds the release key, no copy trusts any release.
  expect((await status(app.url)).unavailable).toBe(releasePublicKey === null ? "no_key" : null);
});

test("the switch is on by default and stays off once turned off; only this computer changes it", async () => {
  const { url, services } = await start("1.2.3");
  const off = await fetch(`${url}/api/updates/settings`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ auto: false }),
  });
  expect(UpdatesStatus.parse(await off.json()).auto).toBe(false);
  const undo = services.allowHost("hub.example.ts.net");
  expect((await updateNow(url, "hub.example.ts.net")).status).toBe(403);
  undo();
});
