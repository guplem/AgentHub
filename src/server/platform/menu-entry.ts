// The entry that opens Agent Hub like any other program: in the Start menu of this Windows user, or
// among the apps of this Linux or Mac user. It runs `agenthub launch`. Agent Hub makes it by itself, because
// an installed copy updates itself and never runs the install script again.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { z } from "zod";
import { writeFileAtomic } from "../state/files.ts";
import { agenthubHome, agenthubPaths } from "../state/paths.ts";
import { windowsHiddenStart, windowsSystemRoot } from "./background.ts";
import type { BuildInfo } from "./build.ts";
import { runCommand, type RunCommand } from "./command.ts";
import { macApp, macRunLine, macScriptLine, makeMacApp, readMacApp, removeMacApp } from "./menu-entry-mac.ts";
import type { System } from "./system.ts";

type Env = Readonly<Record<string, string | undefined>>;

// Where the entry went. The mark stays when the person deletes the entry, so that it never comes back.
const Mark = z.object({ file: z.string().min(1) });

export interface MenuEntry {
  // Makes the entry once, and repairs it when it runs a program at another place. Throws when the
  // system refuses it; the next start tries again.
  // An install also brings the settings of the entry in step with the service that it writes.
  readonly ensure: (when?: "start" | "install") => Promise<void>;
  // False when the entry could not go.
  readonly remove: () => Promise<boolean>;
}

export interface MenuEntryOptions {
  readonly system: Pick<System, "platform" | "self" | "userHome">;
  readonly env: Env;
  readonly build: BuildInfo;
  // The files of the app's icon, for Linux and for a Mac. Windows takes the icon of the program.
  readonly icon?: string | undefined;
  readonly macIcon?: string | undefined;
  readonly run?: RunCommand;
}

const windowsTimeoutMs = 60_000;

// Pure ASCII. Shell.Application and not WScript.Shell, which loses each letter that the code page of
// Windows does not have, such as in the name of a user. The entry is made aside and then copied, so
// the Start menu never reads half of one. The known folder counts, because a company can move it.
const windowsScript = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$name = 'Agent Hub.lnk'
$file = $env:AGENTHUB_ENTRY_FILE
if (-not $file) { $file = [IO.Path]::Combine([Environment]::GetFolderPath('Programs', 'Create'), $name) }
$aside = [IO.Path]::Combine([IO.Path]::GetTempPath(), 'agenthub-' + [guid]::NewGuid())
[void][IO.Directory]::CreateDirectory($aside)
try {
  $made = [IO.Path]::Combine($aside, $name)
  [IO.File]::WriteAllBytes($made, (New-Object byte[] 0))
  $link = (New-Object -ComObject Shell.Application).NameSpace($aside).ParseName($name).GetLink
  $link.Path = $env:AGENTHUB_ENTRY_PROGRAM
  $link.Arguments = $env:AGENTHUB_ENTRY_ARGUMENTS
  $link.WorkingDirectory = $env:AGENTHUB_ENTRY_FOLDER
  $link.SetIconLocation($env:AGENTHUB_ENTRY_ICON, 0)
  $link.Save($made)
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
  [IO.File]::Copy($made, $file, $true)
} finally {
  [IO.Directory]::Delete($aside, $true)
}
[Console]::Out.Write($file)
`;

const set = (value: string | undefined): value is string => value !== undefined && value !== "";

function dataFolder(env: Env, userHome: string): string {
  const data = env["XDG_DATA_HOME"];
  return set(data) && isAbsolute(data) ? data : join(userHome, ".local", "share");
}

// One argument of `Exec=`: quoted, and then escaped again as any text of the file.
function execWord(word: string): string {
  const quoted = `"${word.replace(/["`$\\]/g, "\\$&").replaceAll("%", "%%")}"`;
  return quoted.replaceAll("\\", "\\\\");
}

// The settings that a terminal can have and the desktop does not: without them, the entry would look
// for Agent Hub in another place than the service (`systemdUnit`).
const passedOn = ["XDG_CONFIG_HOME", "AGENTHUB_PORT"] as const;

// The end of the line. A repair looks only at this: a run with other settings must not change them.
const runLine = (self: readonly string[]): string => `${[...self.map(execWord), "launch"].join(" ")}\n`;

const settingsOf = (env: Env): string[] =>
  passedOn.flatMap((name) => {
    const value = env[name];
    return set(value) ? [`${name}=${value}`] : [];
  });

function execLine(self: readonly string[], env: Env): string {
  const settings = settingsOf(env).map(execWord);
  const start = settings.length === 0 ? [] : ["env", ...settings];
  return `Exec=${[...start, runLine(self)].join(" ")}`;
}

export function desktopEntry(self: readonly string[], icon: string, env: Env): string {
  return `[Desktop Entry]
Type=Application
Name=Agent Hub
Comment=Your AI agents
Comment[es]=Tus agentes de IA
Comment[ca]=Els teus agents d'IA
${execLine(self, env)}TryExec=${(self[0] ?? "").replaceAll("\\", "\\\\")}
Icon=${icon.replaceAll("\\", "\\\\")}
Terminal=false
StartupNotify=false
Categories=Utility;
`;
}

// The entry belongs to the usual data home of the person. A second home, such as one of a test, never
// makes it and never takes it away.
function isUsualHome(env: Env): boolean {
  return resolve(agenthubHome(env)) === resolve(agenthubHome({ ...env, AGENTHUB_HOME: "" }));
}

// A release, and not the source, a local build or a demo.
export function isInstalledCopy({ system, env, build }: MenuEntryOptions): boolean {
  return (
    ["win32", "linux", "darwin"].includes(system.platform) &&
    system.self.length === 1 &&
    /^[0-9]+\.[0-9]+\.[0-9]+$/.test(build.version) &&
    env["AGENTHUB_ENGINE"] !== "fake" &&
    isUsualHome(env)
  );
}

export function menuEntryControl(options: MenuEntryOptions): MenuEntry {
  const { system, env } = options;
  const windows = system.platform === "win32";
  const mac = system.platform === "darwin";
  const markFile = agenthubPaths(agenthubHome(env)).stateFile("menu-entry");
  const hidden = windowsHiddenStart(system.self, windowsSystemRoot(env), "launch");
  const iconFile = join(dataFolder(env, system.userHome), "icons/hicolor/512x512/apps/agenthub.png");

  // Undefined when there is a mark that cannot be read: the entry was made once, somewhere.
  const readMark = (): string | null | undefined => {
    if (!existsSync(markFile)) return null;
    try {
      return Mark.parse(JSON.parse(readFileSync(markFile, "utf8"))).file;
    } catch {
      return undefined;
    }
  };

  // Windows keeps the arguments of an entry as UTF-16, so no PowerShell has to read it.
  const isCurrent = (file: string, when: "start" | "install"): boolean => {
    if (mac)
      return readMacApp(file).includes(
        when === "install" ? `\n${macScriptLine(system.self, settingsOf(env))}` : macRunLine(system.self),
      );
    const content = readFileSync(file);
    return windows
      ? content.includes(Buffer.from(hidden.arguments, "utf16le"))
      : content.includes(when === "install" ? execLine(system.self, env) : runLine(system.self));
  };

  const makeOnWindows = async (file: string | null): Promise<string> => {
    const powershell = `${windowsSystemRoot(env)}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
    const result = await (options.run ?? runCommand)(
      [powershell, "-NoProfile", "-NonInteractive", "-Command", windowsScript],
      {
        timeoutMs: windowsTimeoutMs,
        env: {
          // No PSModulePath: one from PowerShell 7 breaks the modules of Windows PowerShell.
          ...Object.fromEntries(
            Object.entries(env).filter(([name]) => name.toUpperCase() !== "PSMODULEPATH"),
          ),
          AGENTHUB_ENTRY_FILE: file ?? "",
          AGENTHUB_ENTRY_PROGRAM: hidden.program,
          AGENTHUB_ENTRY_ARGUMENTS: hidden.arguments,
          // Not the folder of the program: a running Agent Hub would hold it against an uninstall.
          AGENTHUB_ENTRY_FOLDER: system.userHome,
          AGENTHUB_ENTRY_ICON: system.self[0] ?? "",
        },
      },
    );
    const made = result.stdout.trim();
    if (result.exitCode !== 0 || made === "") {
      throw new Error(`Windows did not take the entry: ${result.stderr.trim()}`);
    }
    return made;
  };

  const makeOnLinux = async (file: string | null): Promise<string> => {
    const made = file ?? join(dataFolder(env, system.userHome), "applications", "agenthub.desktop");
    if (options.icon !== undefined) {
      mkdirSync(dirname(iconFile), { recursive: true });
      writeFileSync(iconFile, await Bun.file(options.icon).bytes());
    }
    await writeFileAtomic(made, desktopEntry(system.self, iconFile, env));
    return made;
  };

  const makeOnMac = async (file: string | null): Promise<string> => {
    const app = file ?? macApp(system.userHome);
    const line = macScriptLine(system.self, settingsOf(env));
    await makeMacApp(app, line, options.macIcon, options.run ?? runCommand);
    return app;
  };

  return {
    ensure: async (when = "start") => {
      if (!isInstalledCopy(options)) return;
      const mark = readMark();
      if (mark === undefined) return;
      if (mark !== null && (!existsSync(mark) || isCurrent(mark, when))) return;
      const file = await (windows ? makeOnWindows : mac ? makeOnMac : makeOnLinux)(mark);
      await writeFileAtomic(markFile, `${JSON.stringify({ file }, null, 2)}\n`);
    },
    remove: () => {
      if (!isUsualHome(env)) return Promise.resolve(true);
      const mark = readMark();
      const roaming = env["APPDATA"];
      const usual = windows
        ? join(
            set(roaming) ? roaming : join(system.userHome, "AppData", "Roaming"),
            "Microsoft/Windows/Start Menu/Programs/Agent Hub.lnk",
          )
        : mac
          ? macApp(system.userHome)
          : join(dataFolder(env, system.userHome), "applications", "agenthub.desktop");
      try {
        // On a Mac the entry is a folder. Only one that Agent Hub made goes with all that it holds.
        if (mac) removeMacApp(mark ?? usual);
        else rmSync(mark ?? usual, { force: true });
        if (!windows && !mac) rmSync(iconFile, { force: true });
        rmSync(markFile, { force: true });
        return Promise.resolve(true);
      } catch {
        return Promise.resolve(false);
      }
    },
  };
}
