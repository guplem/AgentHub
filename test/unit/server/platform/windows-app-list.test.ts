import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realSystem } from "../../../../src/server/platform/system.ts";
import { showInAppList } from "../../../../src/server/platform/windows-app-list.ts";

let root = "";
let folder = "";
let calls: string[][] = [];
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "agenthub-app-list-"));
  folder = join(root, "Programs", "AgentHub");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "agenthub.exe"), "x".repeat(5_000));
  calls = [];
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

interface Options {
  version?: string;
  self?: string[];
  platform?: NodeJS.Platform;
  env?: Record<string, string>;
  exitCode?: number;
}
const show = (options: Options = {}): Promise<void> =>
  showInAppList({
    system: {
      ...realSystem(),
      platform: options.platform ?? "win32",
      self: options.self ?? [join(folder, "agenthub.exe")],
      userHome: root,
    },
    env: {
      APPDATA: join(root, "config"),
      XDG_CONFIG_HOME: join(root, "config"),
      LOCALAPPDATA: root,
      ...options.env,
    },
    build: { version: options.version ?? "1.2.3", sha: "" },
    run: (argv) => {
      calls.push([...argv]);
      return Promise.resolve({ exitCode: options.exitCode ?? 0, stdout: "", stderr: "" });
    },
  });
const after = (call: readonly string[], flag: string): string => call[call.indexOf(flag) + 1] ?? "";
const value = (name: string): string => after(calls.find((call) => after(call, "/v") === name) ?? [], "/d");

test("an installed copy says its name, version, icon and size, for this user only", async () => {
  await show();
  expect(value("DisplayName")).toBe("Agent Hub");
  expect(value("DisplayVersion")).toBe("1.2.3");
  expect(value("DisplayIcon")).toBe(join(folder, "agenthub.exe"));
  expect(value("InstallLocation")).toBe(folder);
  expect(value("EstimatedSize")).toBe("5");
  for (const call of calls)
    expect(call[2]).toBe("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AgentHub");
  // Windows shows an entry from its name on, so the way to uninstall is there before.
  expect(after(calls.at(-1)!, "/v")).toBe("DisplayName");
});

test("Uninstall runs the script that lies beside the program", async () => {
  await show();
  const script = join(folder, "uninstall.ps1");
  expect(readFileSync(script, "utf8")).toBe(
    readFileSync(join(import.meta.dir, "../../../../install/uninstall.ps1"), "utf8"),
  );
  expect(value("UninstallString")).toEndWith(
    `\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "${script}"`,
  );
});

test("an old script beside the program is renewed", async () => {
  writeFileSync(join(folder, "uninstall.ps1"), "old");
  await show();
  expect(readFileSync(join(folder, "uninstall.ps1"), "utf8")).toContain("Uninstall-AgentHub");
});

test("only an installed copy at its usual place joins the list", async () => {
  await show({ platform: "linux" });
  await show({ platform: "darwin" });
  await show({ version: "0.0.0-dev" });
  await show({ self: ["C:\\bun.exe", "main.ts"] });
  await show({ self: [join(root, "Downloads", "agenthub.exe")] });
  await show({ env: { AGENTHUB_HOME: join(root, "second") } });
  await show({ env: { AGENTHUB_ENGINE: "fake" } });
  await show({ env: { LOCALAPPDATA: "" } });
  expect(calls).toEqual([]);
  expect(existsSync(join(folder, "uninstall.ps1"))).toBe(false);
});

test("a refusal of Windows is told", async () => {
  let problem = "";
  await show({ exitCode: 1 }).catch((error: unknown) => {
    problem = String(error);
  });
  expect(problem).toContain("Windows did not take");
});
