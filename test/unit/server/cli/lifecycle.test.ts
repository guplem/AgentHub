// Starts a real supervisor and server in the background, as `agenthub start` does after an install.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { systemSpawner, type Spawner } from "../../../../src/server/platform/background.ts";
import { readLocalStatus } from "../../../../src/server/platform/local-server.ts";
import type { System } from "../../../../src/server/platform/system.ts";
import { cli } from "./harness.ts";

let home = "";
let port = 0;
const opened: string[] = [];

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), "agenthub-life-"));
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  port = probe.port ?? 0;
  await probe.stop(true);
});
afterAll(async () => {
  await cli(["stop"], env(), system);
  rmSync(home, { recursive: true, force: true });
});

const env = (): Record<string, string> => ({
  ...(process.env as Record<string, string>),
  AGENTHUB_LANG: "en",
  AGENTHUB_HOME: home,
  AGENTHUB_PORT: String(port),
  AGENTHUB_ENGINE: "fake",
  DISPLAY: ":0",
});

// The browser opens nowhere; the supervisor starts for real, detached, on every system.
const spawn: Spawner = (command, options) => {
  if (command[0] === "sh") {
    opened.push(command.at(-1) ?? "");
    return Promise.resolve(0);
  }
  return systemSpawner(command, options);
};
const system: Partial<System> = {
  platform: "linux",
  self: [process.execPath, resolve(import.meta.dir, "../../../../src/server/main.ts")],
  spawn,
};

async function serverStatus(): Promise<Awaited<ReturnType<typeof readLocalStatus>>> {
  return readLocalStatus(port);
}

test(
  "start, open, a crash, restart and stop, with a real supervisor",
  async () => {
    const url = `http://127.0.0.1:${String(port)}`;
    const started = await cli(["start"], env(), system);
    expect(started.out).toContain(`running at ${url}`);
    const first = await serverStatus();
    expect(first?.supervised).toBe(true);

    expect((await cli(["start"], env(), system)).out).toContain("already running");

    const open = await cli(["open"], env(), system);
    expect(open.out).toContain(`open in your browser: ${url}`);
    expect(opened).toEqual([url]);

    // The supervisor starts a crashed server again by itself, after a short wait.
    process.kill(first?.pid ?? 0, "SIGKILL");
    let after = await serverStatus();
    for (let waited = 0; after?.startedAt === first?.startedAt || after === null; waited += 250) {
      if (waited > 20_000) throw new Error("the server did not come back");
      await Bun.sleep(250);
      after = await serverStatus();
    }
    expect(after.pid).not.toBe(first?.pid);

    const restarted = await cli(["restart"], env(), system);
    expect(restarted.out).toContain(`started again at ${url}`);
    expect((await serverStatus())?.startedAt).not.toBe(after.startedAt);

    const stopped = await cli(["stop"], env(), system);
    expect(stopped.out).toContain("stopped");
    expect(await serverStatus()).toBeNull();
    expect((await cli(["status"], env(), system)).out).toContain("not running");
  },
  { timeout: 120_000 },
);
