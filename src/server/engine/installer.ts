// Runs a vendor's own install script for this user, with no administrator rights, and finds the
// program that it installed.
import { posix, win32 } from "node:path";
import { SetupError } from "../../shared/engine-setup.ts";
import type { RunCommand } from "../platform/command.ts";

export interface ProgramPlaces {
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  readonly environment: Readonly<Record<string, string>>;
  // Finds a name on the PATH, as `Bun.which` does.
  readonly which: (name: string) => string | null;
  readonly exists: (path: string) => boolean;
}

// Where Homebrew and npm put programs on a Mac, which are not on the short PATH of a start at sign-in.
export const macProgramFolders: readonly string[] = ["/opt/homebrew/bin", "/usr/local/bin"];

// The name on the PATH, then the installer's own folder: a fresh install is often not on the PATH
// of a program that was already running. `windowsFolder` counts from the local application data.
export function locateProgram(
  places: ProgramPlaces,
  name: string,
  windowsFolder: readonly string[],
): string | null {
  const onPath = places.which(name);
  const windows = places.platform === "win32";
  // A `.cmd` from npm runs only through a shell, and Agent Hub starts no shell.
  if (onPath !== null && !(windows && /\.(?:cmd|bat|ps1)$/i.test(onPath))) return onPath;
  const localData = places.environment["LOCALAPPDATA"] ?? win32.join(places.homeFolder, "AppData", "Local");
  const installed = windows
    ? win32.join(localData, ...windowsFolder, `${name}.exe`)
    : posix.join(places.homeFolder, ".local", "bin", name);
  if (places.exists(installed)) return installed;
  if (places.platform !== "darwin") return null;
  return macProgramFolders.map((folder) => posix.join(folder, name)).find(places.exists) ?? null;
}

export interface InstallScripts {
  // The address of the script for Linux and for Windows PowerShell.
  readonly sh: string;
  readonly ps1: string;
  // The shell that the Linux script is written for.
  readonly shell: "sh" | "bash";
}

// Run with no PowerShell profile, so a person's settings cannot break it. The Linux script is
// downloaded whole before it runs: a broken download then fails, and never runs by halves.
export function installCommand(platform: NodeJS.Platform, scripts: InstallScripts): string[] {
  if (platform === "win32") {
    return [
      "powershell.exe",
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      `$ErrorActionPreference = 'Stop'; irm ${scripts.ps1} | iex`,
    ];
  }
  return [
    "sh",
    "-c",
    `script=$(curl -fsSL ${scripts.sh}) || exit; printf '%s\\n' "$script" | ${scripts.shell}`,
  ];
}

export interface InstallInputs {
  readonly platform: NodeJS.Platform;
  readonly run: RunCommand;
  readonly environment: Readonly<Record<string, string>>;
}

export async function runInstaller(inputs: InstallInputs, scripts: InstallScripts): Promise<void> {
  const result = await inputs
    .run(installCommand(inputs.platform, scripts), { timeoutMs: 15 * 60_000, env: inputs.environment })
    .catch((error: unknown) => {
      throw new SetupError("failed", error instanceof Error ? error.message : String(error));
    });
  if (result.exitCode === 0) return;
  const words = `${result.stdout}\n${result.stderr}`.trim();
  const last = words.split("\n").at(-1)?.trim().slice(0, 300) ?? "";
  if (/unsupported (?:operating system|cpu|architecture|platform)/i.test(words))
    throw new SetupError("unsupported-system", last);
  const network =
    /could ?n[o']t (?:resolve|connect)|timed out|network|internet|unable to connect|\bssl\b|curl: \(/i;
  throw new SetupError(network.test(words) ? "network" : "failed", last);
}

// The first version number in what `--version` prints.
export function readVersion(stdout: string): string | null {
  return /\d+\.\d+\.\d+\S*/.exec(stdout)?.[0] ?? null;
}
