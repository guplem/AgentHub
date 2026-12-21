import { expect, test } from "bun:test";
import {
  installCommand,
  locateProgram,
  readVersion,
  runInstaller,
  type InstallScripts,
} from "../../../../src/server/engine/installer.ts";
import { SetupError } from "../../../../src/shared/engine-setup.ts";

const scripts: InstallScripts = {
  sh: "https://example.com/install.sh",
  ps1: "https://example.com/install.ps1",
  shell: "sh",
};

test("a program is found on the PATH, else in the installer's folder", () => {
  const places = {
    platform: "linux" as NodeJS.Platform,
    homeFolder: "/home/ana",
    environment: {},
    which: (): string | null => null,
    exists: () => true,
  };
  expect(locateProgram({ ...places, which: () => "/usr/bin/tool" }, "tool", [])).toBe("/usr/bin/tool");
  expect(locateProgram(places, "tool", [])).toBe("/home/ana/.local/bin/tool");
  expect(locateProgram({ ...places, exists: () => false }, "tool", [])).toBeNull();
  const windows = {
    ...places,
    platform: "win32" as NodeJS.Platform,
    homeFolder: "C:\\Users\\Ana",
    which: () => "C:\\npm\\tool.cmd",
  };
  expect(locateProgram(windows, "tool", ["Tool", "bin"])).toBe(
    "C:\\Users\\Ana\\AppData\\Local\\Tool\\bin\\tool.exe",
  );
  expect(locateProgram({ ...windows, environment: { LOCALAPPDATA: "D:\\Local" } }, "tool", ["Tool"])).toBe(
    "D:\\Local\\Tool\\tool.exe",
  );
});

test("the install command runs the vendor's script, with no administrator rights", () => {
  expect(installCommand("linux", scripts).join(" ")).toContain("curl -fsSL https://example.com/install.sh");
  expect(installCommand("win32", scripts).join(" ")).toContain("irm https://example.com/install.ps1 | iex");
});

const failing = async (stderr: string): Promise<unknown> =>
  runInstaller(
    { platform: "linux", environment: {}, run: () => Promise.resolve({ exitCode: 1, stdout: "", stderr }) },
    scripts,
  ).catch((error: unknown) => error);

test("a failed install says what went wrong", async () => {
  const problems = [];
  for (const words of [
    "curl: (6) Could not resolve host: example.com",
    "Fatal: Unsupported operating system: Plan9.",
    "Write Error: Permission denied",
  ]) {
    const error = await failing(words);
    problems.push(error instanceof SetupError ? [error.problem, error.detail] : error);
  }
  expect(problems).toEqual([
    ["network", "curl: (6) Could not resolve host: example.com"],
    ["unsupported-system", "Fatal: Unsupported operating system: Plan9."],
    ["failed", "Write Error: Permission denied"],
  ]);
});

test.skipIf(process.platform === "win32")("a download that fails is a failed install", async () => {
  const { runCommand } = await import("../../../../src/server/platform/command.ts");
  const error: unknown = await runInstaller(
    { platform: "linux", environment: { PATH: process.env["PATH"] ?? "" }, run: runCommand },
    { ...scripts, sh: "http://127.0.0.1:1/install.sh" },
  ).catch((caught: unknown) => caught);
  expect(error instanceof SetupError && error.problem).toBe("network");
});

test("the version comes from the program's own line", () => {
  expect(readVersion("codex-cli 0.179.0\n")).toBe("0.179.0");
  expect(readVersion("")).toBeNull();
});
