import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { autostartControl, type Autostart } from "../../../../src/server/platform/autostart-control.ts";
import { systemdUnitPath } from "../../../../src/server/platform/autostart.ts";
import { launchAgentPath } from "../../../../src/server/platform/launchd.ts";
import { realSystem } from "../../../../src/server/platform/system.ts";

let home = "";
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-autostart-"));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

// A computer whose programs answer with the exit code that `answer` gives.
function control(platform: NodeJS.Platform, answer: (command: string) => number): Autostart {
  return autostartControl(
    {
      ...realSystem(),
      platform,
      userHome: home,
      self: ["agenthub"],
      spawn: (command) => Promise.resolve(answer(command.join(" "))),
    },
    {},
  );
}

test("on Windows the entry of the person is asked, added and removed", async () => {
  let on = false;
  const autostart = control("win32", (command) => {
    if (command.startsWith("reg add")) on = true;
    if (command.startsWith("reg query")) return on ? 0 : 1;
    if (command.startsWith("reg delete")) on = false;
    return 0;
  });
  expect(await autostart.isOn()).toBe(false);
  expect((await autostart.turnOn()).saved).toBe(true);
  expect(await autostart.isOn()).toBe(true);
  expect(await autostart.turnOff()).toBe(true);
  expect(await autostart.isOn()).toBe(false);
  expect(await autostart.turnOff()).toBe(true);
});

test("on Linux turning it off keeps the unit, so an update still starts again", async () => {
  let enabled = false;
  const autostart = control("linux", (command) => {
    if (command.includes(" enable ")) enabled = true;
    if (command.includes(" disable ")) enabled = false;
    if (command.includes(" is-enabled ")) return enabled ? 0 : 1;
    return 0;
  });
  expect(await autostart.isOn()).toBe(false);
  await autostart.turnOn();
  expect(await autostart.isOn()).toBe(true);
  expect(await autostart.turnOff()).toBe(true);
  expect(await autostart.isOn()).toBe(false);
  expect(existsSync(systemdUnitPath(home))).toBe(true);
});

test("on a Mac the entry is a file of the person, and a person can block it in the settings of macOS", async () => {
  let blocked = true;
  const autostart = control("darwin", (command) => {
    if (command.startsWith("launchctl enable gui/")) blocked = false;
    if (command.includes("print-disabled")) return blocked ? 0 : 1;
    return 0;
  });
  expect(await autostart.isOn()).toBe(false);
  expect(await autostart.turnOn()).toEqual({ saved: true, lingers: true });
  expect(await autostart.isOn()).toBe(true);
  blocked = true;
  expect(await autostart.isOn()).toBe(false);
  expect(await autostart.turnOff()).toBe(true);
  expect(existsSync(launchAgentPath(home))).toBe(false);
});

test("with no user systemd it says that it cannot, and writes nothing", async () => {
  const autostart = control("linux", () => 1);
  expect(await autostart.isOn()).toBeNull();
  expect((await autostart.turnOn()).saved).toBe(false);
  expect(existsSync(systemdUnitPath(home))).toBe(false);
});

// A timer that stays behind keeps the command alive, so each install took 30 seconds more.
test("a command ends as soon as its step has answered", async () => {
  const from = (file: string): string =>
    JSON.stringify(join(import.meta.dir, "../../../../src/server", file));
  const program = `
    const { autostartControl } = await import(${from("platform/autostart-control.ts")});
    const { realSystem } = await import(${from("platform/system.ts")});
    await autostartControl({ ...realSystem(), spawn: () => Promise.resolve(0) }, {}).isOn();`;
  const child = Bun.spawn([process.execPath, "-e", program], { stdout: "ignore", stderr: "inherit" });
  const ended = await Promise.race([child.exited, Bun.sleep(8_000).then(() => "still waiting")]);
  child.kill();
  expect(ended).toBe(0);
}, 20_000);
