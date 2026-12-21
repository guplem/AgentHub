import { expect, test } from "bun:test";
import {
  selfCommand,
  startSupervisorInBackground,
  windowsHiddenStart,
  windowsStartNowCommand,
} from "../../../../src/server/platform/background.ts";
import { browserCommand } from "../../../../src/server/platform/browser.ts";

test("from the binary, Agent Hub runs itself; from the source, through bun", () => {
  expect(selfCommand("C:\\AgentHub\\agenthub.exe", "B:/~BUN/root/agenthub.exe")).toEqual([
    "C:\\AgentHub\\agenthub.exe",
  ]);
  expect(selfCommand("/usr/bin/bun", "/repo/src/server/main.ts")).toEqual([
    "/usr/bin/bun",
    "/repo/src/server/main.ts",
  ]);
});

test("Windows starts the supervisor through a headless conhost, with each path quoted", () => {
  const self = ["C:\\Users\\Ana Pi\\AppData\\Local\\Programs\\AgentHub\\agenthub.exe"];
  expect(windowsHiddenStart(self, "C:\\Windows")).toEqual({
    program: "C:\\Windows\\System32\\conhost.exe",
    arguments: '--headless "C:\\Users\\Ana Pi\\AppData\\Local\\Programs\\AgentHub\\agenthub.exe" supervise',
  });
});

test("the start now goes through Start-Process, so conhost gets no input handle, and doubles quotes", () => {
  const command = windowsStartNowCommand(["C:\\O'Brien\\agenthub.exe"], "C:\\Windows");
  expect(command[0]).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
  expect(command.at(-1)).toContain("Start-Process -FilePath 'C:\\Windows\\System32\\conhost.exe'");
  expect(command.at(-1)).toContain("O''Brien");
});

test("Linux starts the supervisor detached; Windows waits for Start-Process", async () => {
  const calls: { command: readonly string[]; detached: boolean }[] = [];
  const spawn = (command: readonly string[], { detached }: { detached: boolean }): Promise<number> => {
    calls.push({ command, detached });
    return Promise.resolve(0);
  };
  expect(await startSupervisorInBackground(["/opt/agenthub"], "linux", {}, spawn)).toBe(true);
  expect(await startSupervisorInBackground(["C:\\agenthub.exe"], "win32", {}, spawn)).toBe(true);
  expect(calls[0]).toEqual({ command: ["/opt/agenthub", "supervise"], detached: true });
  expect(calls[1]?.detached).toBe(false);
  expect(calls[1]?.command.at(-1)).toContain("Start-Process");
});

test("the browser opens through rundll32 on Windows, xdg-open on a Linux desktop, and not at all with no desktop", () => {
  const url = "http://127.0.0.1:7460/?a=1&b=2";
  expect(browserCommand("win32", {}, url)).toEqual(["rundll32.exe", "url.dll,FileProtocolHandler", url]);
  expect(browserCommand("linux", { DISPLAY: ":0" }, url)?.at(-1)).toBe(url);
  expect(browserCommand("linux", {}, url)).toBeNull();
});
