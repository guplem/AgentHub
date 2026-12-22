import { expect, test } from "bun:test";
import {
  detectClaude,
  installClaude,
  installCommand,
  locateClaude,
  readAuthStatus,
  readVersion,
} from "../../../../../src/server/engine/claude-code/program.ts";
import { SetupError } from "../../../../../src/shared/engine-setup.ts";

test("the program is found on the PATH, else in the installer's folder", () => {
  const places = {
    platform: "linux" as const,
    homeFolder: "/home/ana",
    which: () => null,
    exists: () => true,
  };
  expect(locateClaude({ ...places, which: () => "/usr/bin/claude" })).toBe("/usr/bin/claude");
  expect(locateClaude(places)).toBe("/home/ana/.local/bin/claude");
  expect(locateClaude({ ...places, platform: "win32", homeFolder: "C:\\Users\\Ana" })).toBe(
    "C:\\Users\\Ana\\.local\\bin\\claude.exe",
  );
  expect(locateClaude({ ...places, exists: () => false })).toBeNull();
});

test("the installer is Anthropic's own, with no administrator rights", () => {
  expect(installCommand("linux").join(" ")).toContain("https://claude.ai/install.sh");
  expect(installCommand("win32").join(" ")).toContain("https://claude.ai/install.ps1");
});

test("any login of the program counts: a subscription, the Console, a key or a cloud provider", () => {
  for (const authMethod of ["claude.ai", "oauth_token", "console", "api_key", "third_party", "a new name"]) {
    expect(readAuthStatus(JSON.stringify({ loggedIn: true, authMethod }))).toBe(true);
  }
  expect(readAuthStatus('{"loggedIn":true}')).toBe(true);
  expect(readAuthStatus('{"loggedIn":false,"authMethod":"none"}')).toBe(false);
  expect(readAuthStatus("not json")).toBe(false);
});

test("the version comes from the program's own line", () => {
  expect(readVersion("2.1.353 (Claude Code)\n")).toBe("2.1.353");
  expect(readVersion("")).toBeNull();
});

test("detect asks the program for its version and its login", async () => {
  const asked: string[] = [];
  const status = await detectClaude({
    program: "claude",
    environment: {},
    run: (argv) => {
      asked.push(argv.slice(1).join(" "));
      return Promise.resolve({
        exitCode: 0,
        stdout: argv[1] === "--version" ? "2.1.0 (Claude Code)" : '{"loggedIn":true,"authMethod":"console"}',
        stderr: "",
      });
    },
  });
  expect(status).toEqual({ installed: true, loggedIn: true, version: "2.1.0" });
  expect(asked).toEqual(["--version", "auth status --json"]);
  expect(
    await detectClaude({ program: null, environment: {}, run: () => Promise.reject(new Error("no")) }),
  ).toEqual({
    installed: false,
    loggedIn: false,
    version: null,
  });
});

test("a failed install names a network problem with the program's last words", async () => {
  const error: unknown = await installClaude({
    platform: "linux",
    environment: {},
    run: () =>
      Promise.resolve({ exitCode: 6, stdout: "", stderr: "curl: (6) Could not resolve host: claude.ai" }),
  }).catch((caught: unknown) => caught);
  expect(error instanceof SetupError && error.problem).toBe("network");
  expect(error instanceof SetupError && error.detail).toContain("Could not resolve host");
});
