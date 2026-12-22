import { expect, test } from "bun:test";
import { keepAwakeCommand } from "../../../../src/server/platform/keep-awake.ts";

test("Windows asks SetThreadExecutionState through a hidden PowerShell that waits for Agent Hub", () => {
  const command = keepAwakeCommand("win32", { SystemRoot: "C:\\Windows" }, () => false);
  expect(command?.[0]).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
  expect(command).toContain("Hidden");
  const script = Buffer.from(command?.at(-1) ?? "", "base64").toString("utf16le");
  expect(script).toContain("SetThreadExecutionState([uint32]2147483649)");
  expect(script).toContain("Wait-Process -Id ([int]$env:AGENTHUB_AWAKE_FOR)");
});

test("Linux holds a systemd-inhibit sleep lock while Agent Hub runs, when systemd is there", () => {
  const command = keepAwakeCommand("linux", {}, () => true);
  expect(command?.slice(0, 2)).toEqual(["systemd-inhibit", "--what=sleep"]);
  expect(command?.at(-1)).toContain('tail --pid="$AGENTHUB_AWAKE_FOR"');
  expect(keepAwakeCommand("linux", {}, (name) => name !== "systemd-inhibit")).toBeNull();
});

test("a Mac runs caffeinate, which ends with Agent Hub", () => {
  const command = keepAwakeCommand("darwin", {}, () => true);
  expect(command?.at(-1)).toBe('exec caffeinate -i -w "$AGENTHUB_AWAKE_FOR"');
});
