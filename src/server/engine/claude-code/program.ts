// The `claude` program on this computer: where it is, its version, its login, and its install.
// Anthropic's official installer puts it in the person's own folder, with no administrator rights.
import { posix, win32 } from "node:path";
import { SetupError, type EngineStatus } from "../../../shared/engine-setup.ts";
import { CommandMissingError, type RunCommand } from "../../platform/command.ts";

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
  return places.exists(installed) ? installed : null;
}

// The installer command, run with no shell profile so a person's settings cannot break it.
export function installCommand(platform: NodeJS.Platform): string[] {
  if (platform === "win32") {
    return [
      "powershell.exe",
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      "irm https://claude.ai/install.ps1 | iex",
    ];
  }
  return ["bash", "-c", "curl -fsSL https://claude.ai/install.sh | bash"];
}

// Login methods that use a Claude subscription. Anthropic's terms do not let a third-party program
// use them, so Agent Hub counts them as no login. See docs on "Authentication and credential use".
// The turn itself checks the account before it sends anything (`accountRefusal`), so a name that
// is missing here can only make the page show a login as ready.
const subscriptionMethods = new Set(["claude.ai", "claudeai", "oauth", "oauth_token", "subscription"]);

export type AuthKind = "usable" | "subscription" | "none";

// Reads `claude auth status --json`.
export function readAuthKind(stdout: string): AuthKind {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return "none";
  }
  if (typeof parsed !== "object" || parsed === null) return "none";
  const status = parsed as { loggedIn?: unknown; authMethod?: unknown };
  if (status.loggedIn !== true) return "none";
  const method = typeof status.authMethod === "string" ? status.authMethod.toLowerCase() : "";
  return subscriptionMethods.has(method) ? "subscription" : "usable";
}

// A subscription login counts as no login.
export function readAuthStatus(stdout: string): boolean {
  return readAuthKind(stdout) === "usable";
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

export interface InstallInputs {
  readonly platform: NodeJS.Platform;
  readonly run: RunCommand;
  readonly environment: Readonly<Record<string, string>>;
}

export async function installClaude(inputs: InstallInputs): Promise<void> {
  const result = await inputs
    .run(installCommand(inputs.platform), { timeoutMs: 10 * 60_000, env: inputs.environment })
    .catch((error: unknown) => {
      throw new SetupError("failed", error instanceof Error ? error.message : String(error));
    });
  if (result.exitCode === 0) return;
  const words = `${result.stderr}\n${result.stdout}`.trim().split("\n").at(-1)?.slice(0, 300) ?? "";
  const network = /could not resolve|timed out|connection|network|unable to connect|ssl/i.test(words);
  throw new SetupError(network ? "network" : "failed", words);
}
