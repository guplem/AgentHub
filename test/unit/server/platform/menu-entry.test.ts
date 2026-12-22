import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { RunCommand } from "../../../../src/server/platform/command.ts";
import {
  desktopEntry,
  menuEntryControl,
  type MenuEntry,
} from "../../../../src/server/platform/menu-entry.ts";
import { realSystem } from "../../../../src/server/platform/system.ts";
import { agenthubHome } from "../../../../src/server/state/paths.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "agenthub-menu-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// The usual home of a person whose settings folder is in `root`, on both systems.
const usual = (): Record<string, string> => ({
  APPDATA: join(root, "config"),
  XDG_CONFIG_HOME: join(root, "config"),
  XDG_DATA_HOME: join(root, "data"),
});
const desktopFile = (): string => join(root, "data", "applications", "agenthub.desktop");
const linkFile = (): string => join(root, "menu", "Agent Hub.lnk");
const markFile = (): string => join(agenthubHome(usual()), "state", "menu-entry.json");

interface Options {
  env?: Record<string, string>;
  version?: string;
  self?: string[];
  platform?: NodeJS.Platform;
  run?: RunCommand;
}
function control(options: Options = {}): MenuEntry {
  return menuEntryControl({
    system: {
      ...realSystem(),
      platform: options.platform ?? "linux",
      self: options.self ?? ["/home/ana/.local/bin/agenthub"],
      userHome: root,
    },
    env: { ...usual(), ...options.env },
    build: { version: options.version ?? "1.2.3", sha: "" },
    run: options.run ?? (() => Promise.reject(new Error("no command is expected"))),
  });
}

// Stands in for PowerShell: it writes the arguments of the entry as Windows does, in UTF-16.
function fakePowerShell(): { run: RunCommand; calls: () => number } {
  let calls = 0;
  return {
    calls: () => calls,
    run: (_argv, options) => {
      calls += 1;
      const file = (options.env?.["AGENTHUB_ENTRY_FILE"] ?? "") || linkFile();
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(`L ${options.env?.["AGENTHUB_ENTRY_ARGUMENTS"] ?? ""}`, "utf16le"));
      return Promise.resolve({ exitCode: 0, stdout: file, stderr: "" });
    },
  };
}

test("on Linux, the entry runs `launch` of the installed program", async () => {
  await control().ensure();
  const text = readFileSync(desktopFile(), "utf8");
  expect(text).toContain("Name=Agent Hub\n");
  expect(text).toContain('"/home/ana/.local/bin/agenthub" launch\n');
  expect(text).toContain("Terminal=false\n");
  expect(text).toContain("Comment[ca]=");
});

test("a path with special characters stays one argument, and the settings of the session pass on", () => {
  const text = desktopEntry(["/home/a $b/100%/agent\\hub"], "/i.png", {
    XDG_CONFIG_HOME: "/cfg",
    AGENTHUB_PORT: "7999",
    HOME: "/home/a",
  });
  expect(text).toContain(
    'Exec=env "XDG_CONFIG_HOME=/cfg" "AGENTHUB_PORT=7999" "/home/a \\\\$b/100%%/agent\\\\\\\\hub" launch\n',
  );
  expect(text).toContain("TryExec=/home/a $b/100%/agent\\\\hub\n");
  expect(text).toContain("Icon=/i.png\n");
});

test("an entry that the person deleted never comes back, also after the program moved", async () => {
  await control().ensure();
  rmSync(desktopFile());
  await control().ensure();
  await control({ self: ["/new/agenthub"] }).ensure();
  expect(existsSync(desktopFile())).toBe(false);
});

test("an entry that points at an old place is repaired, and a good one stays as it is", async () => {
  await control({ self: ["/old/agenthub"] }).ensure();
  await control().ensure();
  expect(readFileSync(desktopFile(), "utf8")).toContain('"/home/ana/.local/bin/agenthub" launch');
  const edited = `${readFileSync(desktopFile(), "utf8")}X-Mine=1\n`;
  writeFileSync(desktopFile(), edited);
  await control().ensure();
  expect(readFileSync(desktopFile(), "utf8")).toBe(edited);
});

test("an install brings the entry in step with its settings, and a plain start leaves them", async () => {
  await control({ env: { AGENTHUB_PORT: "8000" } }).ensure("install");
  await control().ensure();
  expect(readFileSync(desktopFile(), "utf8")).toContain("AGENTHUB_PORT=8000");
  await control().ensure("install");
  expect(readFileSync(desktopFile(), "utf8")).not.toContain("AGENTHUB_PORT");
});

test("a mark that cannot be read never brings an entry back", async () => {
  await control().ensure();
  rmSync(desktopFile());
  writeFileSync(markFile(), "{");
  await control().ensure();
  expect(existsSync(desktopFile())).toBe(false);
});

test("a second home, the source, a test build and the fake engine never make an entry", async () => {
  await control({ env: { AGENTHUB_HOME: join(root, "second") } }).ensure();
  await control({ self: ["/usr/bin/bun", "/repo/src/server/main.ts"] }).ensure();
  await control({ version: "0.1.0-dev" }).ensure();
  await control({ version: "0.0.0-local" }).ensure();
  await control({ env: { AGENTHUB_ENGINE: "fake" } }).ensure();
  await control({ platform: "freebsd" }).ensure();
  expect(existsSync(desktopFile())).toBe(false);
  expect(existsSync(markFile())).toBe(false);
});

test("AGENTHUB_HOME that names the usual home is no second home", async () => {
  await control({ env: { AGENTHUB_HOME: agenthubHome(usual()) } }).ensure();
  expect(existsSync(desktopFile())).toBe(true);
});

test("remove takes the entry away, and a later install makes it again", async () => {
  await control().ensure();
  expect(await control().remove()).toBe(true);
  expect(existsSync(desktopFile())).toBe(false);
  expect(existsSync(markFile())).toBe(false);
  await control().ensure();
  expect(existsSync(desktopFile())).toBe(true);
});

const appFolder = (): string => join(root, "Applications", "Agent Hub.app");
const appScript = (): string =>
  readFileSync(join(appFolder(), "Contents", "MacOS", "agenthub-launch"), "utf8");
const ok: RunCommand = () => Promise.resolve({ exitCode: 0, stdout: "", stderr: "" });

test("on a Mac, the entry is an app of the person that runs `launch` and shows no Terminal", async () => {
  await control({ platform: "darwin", run: ok, self: ["/Users/o'hara/.local/bin/agenthub"] }).ensure();
  expect(appScript()).toStartWith("#!/bin/sh\n");
  expect(appScript()).toContain("'/Users/o'\\''hara/.local/bin/agenthub' launch ");
  const about = readFileSync(join(appFolder(), "Contents", "Info.plist"), "utf8");
  expect(about).toContain("<key>CFBundleExecutable</key><string>agenthub-launch</string>");
  // Without this, an Apple chip asks for Rosetta before it runs a script.
  expect(about).toContain("<key>LSArchitecturePriority</key>");
});

test("on a Mac, an app at an old place is repaired, a deleted one stays away, and remove takes it all", async () => {
  const mac = (self: string): MenuEntry => control({ platform: "darwin", run: ok, self: [self] });
  await mac("/old/agenthub").ensure();
  await mac("/new/agenthub").ensure();
  expect(appScript()).toContain("'/new/agenthub' launch ");
  expect(await mac("/new/agenthub").remove()).toBe(true);
  expect(existsSync(appFolder())).toBe(false);
  await mac("/new/agenthub").ensure();
  rmSync(appFolder(), { recursive: true });
  await mac("/newer/agenthub").ensure();
  expect(existsSync(appFolder())).toBe(false);
});

test("remove from a second home leaves the entry", async () => {
  await control().ensure();
  expect(await control({ env: { AGENTHUB_HOME: join(root, "second") } }).remove()).toBe(true);
  expect(existsSync(desktopFile())).toBe(true);
});

test("on Windows, PowerShell makes the entry once, and again only for a program that moved", async () => {
  const shell = fakePowerShell();
  const windows = (self: string): MenuEntry =>
    control({ platform: "win32", self: [self], run: shell.run, env: { SystemRoot: "C:\\Windows" } });
  await windows("C:\\Ana\\agenthub.exe").ensure();
  await windows("C:\\Ana\\agenthub.exe").ensure();
  expect(shell.calls()).toBe(1);
  await windows("C:\\New\\agenthub.exe").ensure();
  expect(shell.calls()).toBe(2);
  expect(readFileSync(linkFile()).toString("utf16le")).toContain('--headless "C:\\New\\agenthub.exe" launch');
  rmSync(linkFile());
  await windows("C:\\Newer\\agenthub.exe").ensure();
  expect(shell.calls()).toBe(2);
});

test("a failed PowerShell throws and leaves no mark, so the next start tries again", async () => {
  const failing = control({
    platform: "win32",
    run: () => Promise.resolve({ exitCode: 1, stdout: "", stderr: "Access is denied" }),
  });
  await failing.ensure().then(
    () => {
      throw new Error("it must fail");
    },
    (error: unknown) => {
      expect(String(error)).toContain("Access is denied");
    },
  );
  expect(existsSync(markFile())).toBe(false);
});

// The real PowerShell, with letters that the code page of an English Windows does not have.
test.if(process.platform === "win32")(
  "Windows reads the entry back as it was meant",
  async () => {
    const folder = join(root, "Łucja Ñ 東京");
    const program = join(folder, "agenthub.exe");
    const file = join(folder, "menu", "Agent Hub.lnk");
    mkdirSync(join(agenthubHome(usual()), "state"), { recursive: true });
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(program, "");
    // An entry at an old place, so that the repair writes there and not in the real Start menu.
    writeFileSync(file, "old");
    writeFileSync(markFile(), JSON.stringify({ file }));
    const { runCommand } = await import("../../../../src/server/platform/command.ts");
    await control({
      platform: "win32",
      self: [program],
      run: runCommand,
      env: { ...(process.env as Record<string, string>), ...usual(), AGENTHUB_HOME: "" },
    }).ensure();
    const read = await runCommand(
      [
        "powershell.exe",
        "-NoProfile",
        "-Command",
        "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false;" +
          "$l = (New-Object -ComObject Shell.Application).NameSpace([IO.Path]::GetDirectoryName($env:ENTRY)).ParseName('Agent Hub.lnk').GetLink;" +
          "$icon = ''; [void]$l.GetIconLocation([ref]$icon); $l.Path; $l.Arguments; $icon",
      ],
      { timeoutMs: 60_000, env: { ...process.env, PSModulePath: undefined, ENTRY: file } },
    );
    const [path, args, icon] = read.stdout.trim().split(/\r?\n/);
    expect(path?.toLowerCase()).toEndWith("\\system32\\conhost.exe");
    expect(args).toBe(`--headless "${program}" launch`);
    expect(icon).toBe(program);
  },
  { timeout: 120_000 },
);
