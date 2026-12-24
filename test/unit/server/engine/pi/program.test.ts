import { expect, test } from "bun:test";
import {
  approvalTitle,
  loginCommandName,
  loginRecordPrefix,
  questionTitle,
} from "../../../../../src/server/engine/pi/extensions.ts";
import * as loginCommand from "../../../../../src/server/engine/pi/login-command.ts";
import * as questionTool from "../../../../../src/server/engine/pi/question-tool.ts";
import {
  locatePi,
  piAgentFolder,
  piInstallCommand,
  readPiLogin,
  usualThinking,
} from "../../../../../src/server/engine/pi/program.ts";

test("the extensions and Agent Hub use the same names", () => {
  expect(questionTool.questionTitle).toBe(questionTitle);
  expect(loginCommand.loginCommandName).toBe(loginCommandName);
  expect(loginCommand.loginRecordPrefix).toBe(loginRecordPrefix);
  expect(approvalTitle).toBe("agenthub-approval");
});

test("pi is found on the PATH or in an installer's folder; a Windows .cmd is skipped", () => {
  const places = {
    platform: "linux" as const,
    homeFolder: "/home/ana",
    environment: {},
    which: () => null,
    exists: (p: string) => p === "/home/ana/.local/bin/pi",
  };
  expect(locatePi(places)).toBe("/home/ana/.local/bin/pi");
  const windows = {
    platform: "win32" as const,
    homeFolder: "C:\\Users\\Ana",
    environment: { LOCALAPPDATA: "C:\\Users\\Ana\\AppData\\Local" },
    which: () => "C:\\npm\\pi.cmd",
    exists: () => true,
  };
  expect(locatePi(windows)).toBe("C:\\Users\\Ana\\AppData\\Local\\Programs\\pi\\pi.exe");
});

test("pi's login file counts, but never an Anthropic login", () => {
  expect(readPiLogin('{"openrouter":{}}')).toBe(true);
  expect(readPiLogin('{"anthropic":{}}')).toBe(false);
  expect(readPiLogin(null)).toBe(false);
  expect(piAgentFolder({ platform: "linux", homeFolder: "/home/ana", environment: {} })).toBe(
    "/home/ana/.pi/agent",
  );
});

test("the installer is pi.dev's own", () => {
  expect(piInstallCommand("linux").join(" ")).toContain("https://pi.dev/install.sh");
  expect(piInstallCommand("win32").join(" ")).toContain("https://pi.dev/install.ps1");
});

test("a path with pi's leading @ is checked without it", async () => {
  const { describePiTool } = await import("../../../../../src/server/engine/pi/tools.ts");
  expect(describePiTool("read", { path: "@/etc/hosts" }, "/home/ana/agent", "linux").inside).toBe(false);
  expect(describePiTool("write", { path: "@memory/a.md" }, "/home/ana/agent", "linux").inside).toBe(true);
  expect(describePiTool("write", { path: ".pi/settings.json" }, "/home/ana/agent", "linux").inside).toBe(
    false,
  );
});

test("the usual thinking of pi comes from its settings", () => {
  expect(usualThinking('{"defaultThinkingLevel":"high"}')).toBe("high");
  for (const settings of [null, "", "{", "[]", '{"defaultThinkingLevel":3}'])
    expect(usualThinking(settings)).toBe("medium");
});
