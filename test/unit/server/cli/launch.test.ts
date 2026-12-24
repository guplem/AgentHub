// `agenthub launch`, the command of the Start menu entry, with a real server in this process.
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { CliContext } from "../../../../src/server/cli/command.ts";
import { runCli } from "../../../../src/server/cli/index.ts";
import { claimLaunch, launch, type LaunchTimes } from "../../../../src/server/cli/launch.ts";
import { readLocalStatus } from "../../../../src/server/platform/local-server.ts";
import { readStoredPort, storePort } from "../../../../src/server/platform/port.ts";
import { realSystem } from "../../../../src/server/platform/system.ts";
import { runningUrl, startCli, type CliRun } from "./harness.ts";

// Each test starts a real server, which takes more than 5 seconds on a busy computer.
setDefaultTimeout(60_000);

let home = "";
let port = 0;
let opened: string[] = [];
let starts = 0;
let servers: CliRun[] = [];
const portFile = (): string => join(home, "state", "port.json");

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "agenthub-launch-"));
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  port = probe.port ?? 0;
  await probe.stop(true);
  await storePort(portFile(), port);
  opened = [];
  starts = 0;
  servers = [];
});
afterEach(async () => {
  for (const server of servers) {
    const url = await Promise.race([runningUrl(server).catch(() => null), server.code.then(() => null)]);
    if (url !== null) await fetch(`${url}/api/desktop/quit`, { method: "POST" }).catch(() => undefined);
    await server.code;
  }
  rmSync(home, { recursive: true, force: true });
});

const env = (): Record<string, string> => ({
  AGENTHUB_HOME: home,
  AGENTHUB_ENGINE: "fake",
  DISPLAY: ":0",
});

// The browser only notes the address. A start of the supervisor runs a server in this process.
function context(options: { extra?: Record<string, string>; startAfterMs?: number } = {}): CliContext {
  return {
    argv: [],
    env: { ...env(), ...options.extra },
    build: { version: "1.2.3", sha: "" },
    out: () => undefined,
    err: () => undefined,
    system: {
      ...realSystem(),
      platform: "linux",
      userHome: home,
      self: ["/opt/agenthub"],
      spawn: (command) => {
        if (command[0] === "sh") opened.push(command.at(-1) ?? "");
        else {
          starts += 1;
          setTimeout(() => servers.push(startCli(["run"], env())), options.startAfterMs ?? 0);
        }
        return Promise.resolve(0);
      },
    },
  };
}
const go = (given: CliContext, times: LaunchTimes = {}): Promise<number> =>
  launch(given, () => undefined, times);

async function openedTab(): Promise<string> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const [tab] = opened;
    if (tab !== undefined) return tab;
    await Bun.sleep(25);
  }
  throw new Error("no tab opened");
}

async function textOf(url: string, part: string): Promise<string> {
  let text = "";
  for (let attempt = 0; attempt < 400; attempt += 1) {
    text = await (await fetch(url)).text();
    if (text.includes(part)) return text;
    await Bun.sleep(25);
  }
  throw new Error(`"${part}" never showed: ${text}`);
}

test("it starts a stopped Agent Hub once and opens its page; two clicks at once open one tab", async () => {
  const codes = await Promise.all([go(context()), go(context())]);
  expect(codes).toEqual([0, 0]);
  expect(starts).toBe(1);
  expect(opened).toEqual([`http://127.0.0.1:${String(port)}`]);
});

test("when Agent Hub runs, it only opens the page", async () => {
  const server = startCli(["run"], env());
  servers.push(server);
  await runningUrl(server);
  expect(await go(context())).toBe(0);
  expect(starts).toBe(0);
  expect(opened).toEqual([`http://127.0.0.1:${String(port)}`]);
});

test("a slow start shows its page, which goes on to Agent Hub in the same tab", async () => {
  const launching = go(context({ startAfterMs: 800 }), { slowMs: 50 });
  const tab = await openedTab();
  expect(await (await fetch(tab)).text()).toContain("Agent Hub is starting");
  await textOf(tab, `url=http://127.0.0.1:${String(port)}"`);
  expect(await launching).toBe(0);
  expect(opened).toEqual([tab]);
});

test("a taken port shows why, and one button moves Agent Hub to another address", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port, fetch: () => new Response("") });
  try {
    const launching = go(context());
    const tab = await openedTab();
    await textOf(tab, "Another program on this computer uses the address");
    await fetch(`${tab}port`, { method: "POST" });
    await textOf(tab, "Agent Hub is ready");
    expect(await launching).toBe(0);
    const moved = readStoredPort(portFile()) ?? 0;
    expect(moved).toBeGreaterThan(port);
    expect(await readLocalStatus(moved)).not.toBeNull();
    expect(opened).toEqual([tab]);
  } finally {
    await blocker.stop(true);
  }
});

test("the button of an old page keeps the address when the other program is gone", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port, fetch: () => new Response("") });
  const launching = go(context());
  const tab = await openedTab();
  await textOf(tab, "Another program on this computer uses the address");
  await blocker.stop(true);
  await fetch(`${tab}port`, { method: "POST" });
  await textOf(tab, "Agent Hub is ready");
  await launching;
  expect(readStoredPort(portFile())).toBe(port);
});

test("a click right after Quit starts Agent Hub once the old one is gone", async () => {
  // The supervisor of before still holds its lock for a moment.
  const lock = join(home, "state", "supervisor.lock");
  const { pid, bootId } = realSystem();
  writeFileSync(lock, `${String(pid)}\n${bootId ?? ""}\nheartbeat\n`);
  setTimeout(() => {
    rmSync(lock);
  }, 700);
  expect(await go(context())).toBe(0);
  expect(starts).toBe(1);
  expect(opened).toEqual([`http://127.0.0.1:${String(port)}`]);
});

test("a systemd that still ends the old service gets the start again", async () => {
  const unit = join(home, ".config", "systemd", "user");
  mkdirSync(unit, { recursive: true });
  writeFileSync(join(unit, "agenthub.service"), "");
  const given = context();
  let asked = 0;
  const system: CliContext["system"] = {
    ...given.system,
    spawn: (command, options) => {
      // The first start finds the service still active, so systemd does nothing.
      if (command[0] === "systemctl" && (asked += 1) === 1) return Promise.resolve(0);
      return given.system.spawn(command, options);
    },
  };
  expect(await go({ ...given, system })).toBe(0);
  expect(starts).toBe(1);
});

test.if(process.platform === "linux")(
  "the process ends as soon as its work is done",
  async () => {
    const main = resolve(import.meta.dir, "../../../../src/server/main.ts");
    const server = startCli(["run"], env());
    servers.push(server);
    await runningUrl(server);
    const before = Date.now();
    // With no display, no browser opens.
    const quiet = { PATH: process.env["PATH"], HOME: home, AGENTHUB_HOME: home };
    await Bun.spawn([process.execPath, main, "launch"], { env: quiet, stdio: ["ignore", "ignore", "ignore"] })
      .exited;
    expect(Date.now() - before).toBeLessThan(5_000);
  },
  15_000,
);

test("an uninstall during a start ends the launch: it opens nothing and starts nothing again", async () => {
  // Another start holds the lock of the supervisor, and goes away after the uninstall.
  const lock = join(home, "state", "supervisor.lock");
  const { pid, bootId } = realSystem();
  writeFileSync(lock, `${String(pid)}\n${bootId ?? ""}\nheartbeat\n`);
  const launching = go(context());
  await Bun.sleep(300);
  rmSync(join(home, "state", "launch.json"));
  rmSync(lock);
  expect(await launching).toBe(0);
  await Bun.sleep(600);
  expect({ starts, opened }).toEqual({ starts: 0, opened: [] });
  expect(existsSync(join(home, "state", "launch.json"))).toBe(false);
});

test("an uninstall ends the page of a problem that nobody closed", async () => {
  const launching = go(context({ extra: { AGENTHUB_PORT: "many" } }));
  await openedTab();
  const claim = join(home, "state", "launch.json");
  await Bun.sleep(100);
  expect(existsSync(claim)).toBe(true);
  rmSync(claim);
  expect(await launching).toBe(0);
});

test("the Agent Hub of another person on the same port is a taken port, and stays untouched", async () => {
  const asked: string[] = [];
  const theirs = Bun.serve({
    hostname: "127.0.0.1",
    port,
    fetch: (request) => {
      const path = new URL(request.url).pathname;
      if (path !== "/api/desktop/status") asked.push(path);
      return Response.json({
        app: "agenthub",
        version: "1.2.3",
        port,
        activity: "idle",
        supervised: true,
        pid: 1,
        startedAt: "2026-01-01T00:00:00.000Z",
      });
    },
  });
  try {
    const launching = go(context());
    const tab = await openedTab();
    await textOf(tab, "Another program on this computer uses the address");
    await fetch(`${tab}port`, { method: "POST" });
    await textOf(tab, "Agent Hub is ready");
    await launching;
    expect(asked).toEqual([]);
  } finally {
    await theirs.stop(true);
  }
});

test("wrong settings show that Agent Hub did not start", async () => {
  const launching = go(context({ extra: { AGENTHUB_PORT: "many" } }), { pageLifeMs: 300 });
  expect(await (await fetch(await openedTab())).text()).toContain("Agent Hub did not start");
  expect(await launching).toBe(0);
});

test("a data home that takes no file still shows that Agent Hub did not start", async () => {
  // A file where the folders go, as a stand-in for a full disk.
  const blocked = join(home, "blocked");
  writeFileSync(blocked, "");
  const given = context({ extra: { AGENTHUB_HOME: blocked, AGENTHUB_PORT: "many" } });
  void runCli({ ...given, argv: ["launch"] });
  const tab = await openedTab();
  expect(await (await fetch(tab)).text()).toContain("Agent Hub did not start");
  // The page has no claim that an uninstall could take away, so it stays.
  await Bun.sleep(1_500);
  expect((await fetch(tab)).status).toBe(200);
});

test("a claim blocks a second launch while the first works, and for a double click after it", () => {
  const file = join(home, "state", "launch.json");
  const alive = { pid: 11, isProcessAlive: () => true };
  const gone = { pid: 12, isProcessAlive: () => false };
  expect(claimLaunch(file, alive)).toBe(true);
  expect(claimLaunch(file, alive)).toBe(false);
  // The first one crashed.
  expect(claimLaunch(file, gone)).toBe(true);
  writeFileSync(file, "0");
  expect(claimLaunch(file, alive)).toBe(false);
  const before = new Date(Date.now() - 5_000);
  utimesSync(file, before, before);
  expect(claimLaunch(file, alive)).toBe(true);
});

// Windows answers EPERM for a file that another program deletes at that moment.
test("two clicks where Windows still deletes the guard of the other one open one tab", () => {
  const file = join(home, "state", "launch.json");
  const alive = { pid: 11, isProcessAlive: () => true };
  const refused = (): never => {
    throw Object.assign(new Error("EPERM"), { code: "EPERM" });
  };
  let tries = 0;
  const guard = (path: string): void => {
    tries += 1;
    if (tries < 3) refused();
    writeFileSync(path, "", { flag: "wx" });
  };
  expect(claimLaunch(file, alive)).toBe(true);
  expect(claimLaunch(file, alive, Date.now(), guard)).toBe(false);
  expect(tries).toBe(3);
  // A folder that takes no files is another problem, and the launch says so in its log.
  expect(() => claimLaunch(file, alive, Date.now(), refused)).toThrow("EPERM");
});
