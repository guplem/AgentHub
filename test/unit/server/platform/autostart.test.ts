import { expect, test } from "bun:test";
import { join } from "node:path";
import {
  servicePath,
  systemdQuoted,
  systemdUnit,
  systemdUnitPath,
  windowsRunKeyCommands,
} from "../../../../src/server/platform/autostart.ts";

test("Windows saves a Run value that starts the supervisor through a headless conhost", () => {
  const commands = windowsRunKeyCommands(["C:\\Users\\Ana Pi\\AgentHub\\agenthub.exe"], {
    SystemRoot: "C:\\Windows",
  });
  expect(commands.add).toEqual([
    "reg",
    "add",
    "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    "/v",
    "AgentHub",
    "/t",
    "REG_SZ",
    "/d",
    '"C:\\Windows\\System32\\conhost.exe" --headless "C:\\Users\\Ana Pi\\AgentHub\\agenthub.exe" supervise',
    "/f",
  ]);
  expect(commands.query.slice(0, 2)).toEqual(["reg", "query"]);
  expect(commands.remove).toContain("/f");
});

test("the systemd unit runs the supervisor and never restarts on codes 2, 3 and 5", () => {
  const unit = systemdUnit(["/home/ana/.local/bin/agenthub"], {
    PATH: "/usr/bin:/tmp/bun-node-1:/home/ana/node_modules/.bin:/usr/bin",
    AGENTHUB_LANG: "ca",
  });
  expect(unit).toContain('ExecStart="/home/ana/.local/bin/agenthub" "supervise"');
  expect(unit).toContain("RestartPreventExitStatus=2 3 5");
  expect(unit).toContain('Environment="PATH=/usr/bin"');
  expect(unit).toContain('Environment="AGENTHUB_LANG=ca"');
  expect(unit).toContain("WantedBy=default.target");
});

test("unit values keep spaces, percent signs and dollars as they are", () => {
  expect(systemdQuoted("/opt/My Apps/agenthub", "command")).toBe('"/opt/My Apps/agenthub"');
  expect(systemdQuoted("50%", "environment")).toBe('"50%%"');
  expect(systemdQuoted("$HOME", "command")).toBe('"$$HOME"');
  expect(systemdQuoted("$HOME", "environment")).toBe('"$HOME"');
  expect(servicePath("/a::/b:/a")).toBe("/a:/b");
});

test("the unit lives in the user's systemd folder, under XDG_CONFIG_HOME when set", () => {
  expect(systemdUnitPath({}, "/home/ana")).toBe(
    join("/home/ana", ".config", "systemd", "user", "agenthub.service"),
  );
  expect(systemdUnitPath({ XDG_CONFIG_HOME: "/cfg" }, "/home/ana")).toBe(
    join("/cfg", "systemd", "user", "agenthub.service"),
  );
});
