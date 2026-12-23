import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { exitCodes } from "../../../../src/server/platform/exit-codes.ts";
import { readStoredPort } from "../../../../src/server/platform/port.ts";
import { realSystem, type System } from "../../../../src/server/platform/system.ts";
import { cli, runningUrl, startCli, type CliRun } from "./harness.ts";

let home = "";
let servers: CliRun[] = [];
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-service-"));
  servers = [];
});
afterEach(async () => {
  for (const server of servers) {
    const url = await runningUrl(server).catch(() => null);
    if (url !== null) await fetch(`${url}/api/desktop/quit`, { method: "POST" }).catch(() => undefined);
    await server.code;
  }
  rmSync(home, { recursive: true, force: true });
});

const env = (): Record<string, string> => ({
  AGENTHUB_HOME: home,
  AGENTHUB_ENGINE: "fake",
});

// Records each command. A start of Agent Hub runs a real server in this process instead.
function fakeSystem(
  platform: NodeJS.Platform,
  answers: (command: readonly string[]) => number = () => 0,
): { commands: string[]; system: Partial<System> } {
  const commands: string[] = [];
  const spawn: System["spawn"] = (command) => {
    commands.push(command.join(" "));
    const starts =
      command.join(" ").includes("Start-Process") ||
      command.join(" ") === "systemctl --user start agenthub.service" ||
      (command[1] === "bootstrap" && answers(command) === 0) ||
      command.join(" ") === "/opt/agenthub/agenthub supervise";
    if (starts) servers.push(startCli(["run"], env()));
    return Promise.resolve(answers(command));
  };
  const system: Partial<System> = {
    platform,
    spawn,
    self: ["/opt/agenthub/agenthub"],
    userHome: home,
    userName: "ana",
  };
  return { commands, system };
}

test("on Linux, install writes the unit, enables it, keeps the port, and starts Agent Hub", async () => {
  const { commands, system } = fakeSystem("linux");
  const result = await cli(["service", "install"], env(), system);
  const unit = join(home, ".config", "systemd", "user", "agenthub.service");
  expect(readFileSync(unit, "utf8")).toContain('ExecStart="/opt/agenthub/agenthub" "supervise"');
  expect(commands).toContain("systemctl --user daemon-reload");
  expect(commands).toContain("systemctl --user enable agenthub.service");
  expect(commands).toContain("systemctl --user start agenthub.service");
  const port = readStoredPort(join(home, "state", "port.json"));
  expect(port).toBeGreaterThanOrEqual(7460);
  expect(result.out).toContain("starts by itself when you sign in");
  expect(result.out).toContain(`running at http://127.0.0.1:${String(port)}`);
  expect((await cli(["service", "status"], env(), system)).out).toContain("starts by itself");

  const removed = await cli(["service", "remove"], env(), system);
  expect(removed.out).toContain("no longer starts");
  expect(commands).toContain("systemctl --user disable agenthub.service");
  expect(existsSync(unit)).toBe(false);
  expect((await cli(["service", "status"], env(), system)).out).toContain("does not start by itself");
});

test("on a Mac, install writes the LaunchAgent and launchd starts Agent Hub", async () => {
  // Nothing is loaded yet, so the first start loads the file.
  const { commands, system } = fakeSystem("darwin", (command) => (command[1] === "kickstart" ? 113 : 0));
  const result = await cli(["service", "install"], env(), system);
  const file = join(home, "Library", "LaunchAgents", "com.triunitystudios.agenthub.plist");
  expect(readFileSync(file, "utf8")).toContain("<string>/opt/agenthub/agenthub</string>");
  expect(commands.some((line) => /^launchctl bootstrap gui\/\d+ .*agenthub\.plist$/.test(line))).toBe(true);
  expect(commands).not.toContain("/opt/agenthub/agenthub supervise");
  // An entry that launchd holds from before goes first, so that a new port or program counts at once.
  const steps = commands.map((line) => line.split(" ")[1]);
  expect(steps.indexOf("bootout")).toBeLessThan(steps.indexOf("bootstrap"));
  expect(steps).toContain("bootout");
  expect(result.out).toContain("running at");
  expect(result.code).toBe(0);

  await cli(["service", "remove"], env(), system);
  expect(existsSync(file)).toBe(false);
  expect(commands.at(-1)).toMatch(/^launchctl bootout gui\/\d+\/com\.triunitystudios\.agenthub$/);
});

test("on a slow Mac, a start that takes its time is never thrown away", async () => {
  const { commands, system } = fakeSystem("darwin");
  // The first load only starts slowly: nothing holds a lock yet, and the wait asks again.
  let loads = 0;
  const spawn: System["spawn"] = (command, options) => {
    if (command[1] === "bootstrap" && (loads += 1) === 1) {
      commands.push(command.join(" "));
      return Promise.resolve(0);
    }
    if (command[1] === "kickstart") return Promise.resolve(1);
    return system.spawn!(command, options);
  };
  const result = await cli(["service", "install"], env(), { ...system, spawn });
  expect(result.out).toContain("running at");
  expect(commands.filter((line) => line.startsWith("launchctl bootout"))).toHaveLength(1);
});

test("on a Mac where launchd does not answer, Agent Hub still starts", async () => {
  const { commands, system } = fakeSystem("darwin", (command) => (command[0] === "launchctl" ? 1 : 0));
  const result = await cli(["service", "install"], env(), system);
  expect(commands).toContain("/opt/agenthub/agenthub supervise");
  expect(result.out).toContain("running at");
});

test("on Linux, a refused linger says what an administrator can do, and the install goes on", async () => {
  const { system } = fakeSystem("linux", (command) => (command[0] === "loginctl" ? 1 : 0));
  const result = await cli(["service", "install"], env(), system);
  expect(result.out).toContain("Ask an administrator to keep it on");
  expect(result.code).toBe(0);
});

test("on Windows, install saves the Run value and starts Agent Hub hidden", async () => {
  let saved = false;
  const { commands, system } = fakeSystem("win32", (command) => {
    if (command.includes("add")) saved = true;
    if (command.includes("delete")) saved = false;
    return command.includes("query") && !saved ? 1 : 0;
  });
  const result = await cli(["service", "install"], { ...env(), SystemRoot: "C:\\Windows" }, system);
  expect(
    commands.some((line) =>
      line.startsWith("reg add HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"),
    ),
  ).toBe(true);
  expect(commands.some((line) => line.includes("Start-Process"))).toBe(true);
  expect(result.out).toContain("running at");
  expect((await cli(["service", "status"], env(), system)).out).toContain("starts by itself");
  await cli(["service", "remove"], env(), system);
  expect(saved).toBe(false);
});

test("remove takes the address inside Tailscale away, when there is one", async () => {
  const { commands, system } = fakeSystem("linux");
  await cli(["service", "remove"], env(), system);
  expect(commands.filter((line) => line.includes("serve"))).toEqual([]);
  const access = join(home, "state", "remote.access.json");
  mkdirSync(dirname(access), { recursive: true });
  writeFileSync(access, JSON.stringify({ wasReady: true, port: 7460 }));
  await cli(["service", "remove"], env(), system);
  expect(commands.filter((line) => line.endsWith("serve --https=7460 off"))).toHaveLength(1);
});

test("a stored port stays as it is", async () => {
  const { system } = fakeSystem("linux", (command) => (command.join(" ").includes("start") ? 1 : 0));
  await cli(["port", "7999"], env(), { platform: "linux", self: ["x"], spawn: () => Promise.resolve(1) });
  await cli(["service", "install"], env(), system);
  expect(readStoredPort(join(home, "state", "port.json"))).toBe(7999);
});

test("a wrong action shows the three choices", async () => {
  const result = await cli(["service", "fly"], env());
  expect(result.code).toBe(2);
  expect(result.err).toContain("install, remove or status");
});

test("with no user systemd, install writes no unit, still starts Agent Hub, and says it will not start by itself", async () => {
  const { commands, system } = fakeSystem("linux", (command) =>
    command.join(" ") === "systemctl --user show-environment" ? 1 : 0,
  );
  const result = await cli(["service", "install"], env(), system);
  expect(existsSync(join(home, ".config", "systemd", "user", "agenthub.service"))).toBe(false);
  expect(commands).toContain("/opt/agenthub/agenthub supervise");
  expect(result.out).toContain("running at");
  expect(result.err).toContain("could not be set to start when you sign in");
  expect(result.code).toBe(exitCodes.notSaved);
});

test("another program on 7460 makes the install store the next free port", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 7460, fetch: () => new Response("") });
  try {
    const { system } = fakeSystem("linux", (command) => (command.join(" ").includes(" start ") ? 1 : 0));
    await cli(["service", "install"], env(), system);
    expect(readStoredPort(join(home, "state", "port.json"))).toBeGreaterThan(7460);
  } finally {
    await blocker.stop(true);
  }
});

test("on Windows, a query that never answers is no proof that the start at sign-in is off", async () => {
  const { system } = fakeSystem("win32", (command) => (command.includes("query") ? -1 : 0));
  const result = await cli(["service", "remove"], env(), system);
  expect(result.code).toBe(1);
  expect(result.err).toContain("could not be turned off");
});

test("on Linux, a failed re-install keeps the unit that worked before", async () => {
  const { system } = fakeSystem("linux");
  await cli(["service", "install"], env(), system);
  const unit = join(home, ".config", "systemd", "user", "agenthub.service");
  const before = readFileSync(unit, "utf8");
  const failing = fakeSystem("linux", (command) =>
    command.join(" ") === "systemctl --user enable agenthub.service" ? 1 : 0,
  );
  await cli(
    ["service", "install"],
    { ...env(), AGENTHUB_LANG: "ca" },
    { ...failing.system, self: ["/new/agenthub"] },
  );
  expect(readFileSync(unit, "utf8")).toBe(before);
});

test("install puts Agent Hub among the apps, and remove takes it away", async () => {
  // The usual home of a person, on the system of this test too. No fake engine: it makes no entry.
  const own = {
    APPDATA: join(home, "config"),
    XDG_CONFIG_HOME: join(home, "config"),
    XDG_DATA_HOME: join(home, "data"),
  };
  const { system } = fakeSystem("linux", (command) => (command.join(" ").includes(" start ") ? 1 : 0));
  // The start itself is not part of this test.
  const quiet = { ...system, spawn: () => Promise.resolve(1) };
  const entry = join(home, "data", "applications", "agenthub.desktop");
  await cli(["service", "install"], own, quiet);
  expect(readFileSync(entry, "utf8")).toContain('"/opt/agenthub/agenthub" launch');
  await cli(["service", "remove"], own, quiet);
  expect(existsSync(entry)).toBe(false);
});

test("an older Agent Hub that does not stop has its own exit code, so an install never calls it ready", async () => {
  // It holds the lock of this home: only then it is the person's own.
  const { pid, bootId } = realSystem();
  mkdirSync(join(home, "state"), { recursive: true });
  writeFileSync(join(home, "state", "instance.lock"), `${String(pid)}\n${bootId ?? ""}\nheartbeat\n`);
  const old = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request): Response =>
      new URL(request.url).pathname.endsWith("/status")
        ? Response.json({
            app: "agenthub",
            version: "0.0.0-old",
            port: Number(new URL(request.url).port),
            activity: "idle",
            supervised: false,
            pid,
            startedAt: "2026-01-01T00:00:00Z",
          })
        : new Response(null, { status: 500 }),
  });
  try {
    const { system } = fakeSystem("linux");
    const result = await cli(["service", "install"], { ...env(), AGENTHUB_PORT: String(old.port) }, system);
    expect(result.err).toContain("did not stop");
    expect(result.code).toBe(exitCodes.notStopped);
  } finally {
    await old.stop(true);
  }
});
