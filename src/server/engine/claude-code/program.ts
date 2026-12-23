// The `claude` program on this computer: where it is, its version, its login, and its install.
// Anthropic's official installer puts it in the person's own folder, with no administrator rights.
import { posix, win32 } from "node:path";
import type { EngineStatus } from "../../../shared/engine-setup.ts";
import { CommandMissingError, type RunCommand } from "../../platform/command.ts";
import { macProgramFolders, runInstaller, type InstallInputs, type InstallScripts } from "../installer.ts";

export interface ProgramPlaces {
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  // Finds a name on the PATH, as `Bun.which` does.
  readonly which: (name: string) => string | null;
  readonly exists: (path: string) => boolean;
}

// The name on the PATH, then the installer's own folder: a fresh install is often not on the PATH
// of a program that was already running.
export function locateClaude(places: ProgramPlaces): string | null {
  const onPath = places.which("claude");
  // On Windows a `claude.cmd` from npm runs only through a shell, and the SDK starts no shell.
  const runnable = onPath !== null && !(places.platform === "win32" && /\.(?:cmd|bat)$/i.test(onPath));
  if (runnable) return onPath;
  const path = places.platform === "win32" ? win32 : posix;
  const installed = path.join(
    places.homeFolder,
    ".local",
    "bin",
    places.platform === "win32" ? "claude.exe" : "claude",
  );
  if (places.exists(installed)) return installed;
  if (places.platform !== "darwin") return null;
  return macProgramFolders.map((folder) => posix.join(folder, "claude")).find(places.exists) ?? null;
}

const scripts: InstallScripts = {
  sh: "https://claude.ai/install.sh",
  ps1: "https://claude.ai/install.ps1",
  shell: "bash",
};

// Reads `claude auth status --json`. Any login of the program counts: a Claude subscription, the
// Console, an API key or a cloud provider. The program itself picks which one a turn uses.
export function readAuthStatus(stdout: string): boolean {
  try {
    const status: unknown = JSON.parse(stdout);
    return typeof status === "object" && status !== null && "loggedIn" in status && status.loggedIn === true;
  } catch {
    return false;
  }
}

// `claude --version` prints such as "2.1.353 (Claude Code)".
export function readVersion(stdout: string): string | null {
  return /\d+\.\d+\.\d+\S*/.exec(stdout)?.[0] ?? null;
}

export interface DetectInputs {
  readonly program: string | null;
  readonly run: RunCommand;
  readonly environment: Readonly<Record<string, string>>;
}

export async function detectClaude(inputs: DetectInputs): Promise<EngineStatus> {
  const none: EngineStatus = { installed: false, loggedIn: false, version: null };
  if (inputs.program === null) return none;
  const options = { timeoutMs: 15_000, env: inputs.environment };
  try {
    const version = await inputs.run([inputs.program, "--version"], options);
    if (version.exitCode !== 0) return none;
    const auth = await inputs.run([inputs.program, "auth", "status", "--json"], options);
    return { installed: true, loggedIn: readAuthStatus(auth.stdout), version: readVersion(version.stdout) };
  } catch (error) {
    if (error instanceof CommandMissingError) return none;
    throw error;
  }
}

export const installClaude = (inputs: InstallInputs): Promise<void> => runInstaller(inputs, scripts);
