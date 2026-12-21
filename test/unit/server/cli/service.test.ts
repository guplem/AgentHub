import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStoredPort } from "../../../../src/server/platform/port.ts";
import type { System } from "../../../../src/server/platform/system.ts";
import { cli, runningUrl, startCli, type CliRun } from "./harness.ts";

let home = "";
let config = "";
let servers: CliRun[] = [];
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-service-"));
  config = join(home, "config");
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
  XDG_CONFIG_HOME: config,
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
      command.join(" ") === "systemctl --user start agenthub.service";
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
  const unit = join(config, "systemd", "user", "agenthub.service");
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
  expect(commands).toContain("systemctl --user disable --now agenthub.service");
  expect(existsSync(unit)).toBe(false);
  expect((await cli(["service", "status"], env(), system)).out).toContain("does not start by itself");
});

test("on Linux, a refused linger says what an administrator can do, and the install goes on", async () => {
  const { system } = fakeSystem("linux", (command) => (command[0] === "loginctl" ? 1 : 0));
  const result = await cli(["service", "install"], env(), system);
  expect(result.out).toContain("sudo loginctl enable-linger ana");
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
  expect((await cli(["service", "status"], env(), system)).code).toBe(0);
  await cli(["service", "remove"], env(), system);
  expect(saved).toBe(false);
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
  expect(result.err).toContain("agenthub service install");
});
