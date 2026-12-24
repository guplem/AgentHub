// The `pi` program on this computer: where it is, its version, its login and its install. The
// pi.dev installer puts it in the person's own folder, with no administrator rights.
import { posix, win32 } from "node:path";
import { SetupError } from "../../../shared/engine-setup.ts";
import type { RunCommand } from "../../platform/command.ts";
import { macProgramFolders } from "../installer.ts";

export interface PiPlaces {
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly which: (name: string) => string | null;
  readonly exists: (path: string) => boolean;
}

// The places of each installer: a fresh install is often not on the PATH of a running program.
export function piCandidates(places: PiPlaces): string[] {
  if (places.platform === "win32") {
    const local = places.environment["LOCALAPPDATA"] ?? win32.join(places.homeFolder, "AppData", "Local");
    return [win32.join(local, "Programs", "pi", "pi.exe")];
  }
  return [
    posix.join(places.homeFolder, ".local", "lib", "pi", "pi"),
    posix.join(places.homeFolder, ".local", "bin", "pi"),
    posix.join(places.homeFolder, ".pi", "agent", "bin", "pi"),
    ...(places.platform === "darwin" ? macProgramFolders.map((folder) => posix.join(folder, "pi")) : []),
  ];
}

export function locatePi(places: PiPlaces): string | null {
  const onPath = places.which("pi");
  // On Windows a `.cmd` launcher runs only through a shell, and Agent Hub starts no shell.
  if (onPath !== null && !(places.platform === "win32" && /\.(?:cmd|bat)$/i.test(onPath))) return onPath;
  return piCandidates(places).find((path) => places.exists(path)) ?? null;
}

// Pi's own folder, where it keeps its login (`auth.json`).
export function piAgentFolder(places: Pick<PiPlaces, "platform" | "homeFolder" | "environment">): string {
  const set = places.environment["PI_CODING_AGENT_DIR"];
  if (set !== undefined && set !== "") return set;
  return (places.platform === "win32" ? win32 : posix).join(places.homeFolder, ".pi", "agent");
}

// Agent Hub never logs in to Anthropic through pi: Anthropic's terms, and pi bills it as extra use.
export const refusedProviders: readonly string[] = ["anthropic"];

// Whether pi's `auth.json` holds a login of a provider that Agent Hub uses.
export function readPiLogin(text: string | null): boolean {
  if (text === null) return false;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) return false;
    return Object.keys(value).some((provider) => !refusedProviders.includes(provider));
  } catch {
    return false;
  }
}

// The variables of a Claude or Anthropic login. Pi never gets them, so it cannot bill them.
const anthropicVariables = new Set([
  "CLAUDE_CODE_OAUTH_TOKEN",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_OAUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
]);

export function withoutAnthropicLogin(environment: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(environment).filter(([name]) => !anthropicVariables.has(name)));
}

export function readVersion(stdout: string): string | null {
  return /\d+\.\d+\.\d+\S*/.exec(stdout)?.[0] ?? null;
}

export function piInstallCommand(platform: NodeJS.Platform): string[] {
  if (platform === "win32") {
    return [
      "powershell.exe",
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      "irm https://pi.dev/install.ps1 | iex",
    ];
  }
  return ["sh", "-c", "curl -fsSL https://pi.dev/install.sh | sh"];
}

export async function installPi(inputs: {
  readonly platform: NodeJS.Platform;
  readonly run: RunCommand;
  readonly environment: Readonly<Record<string, string>>;
}): Promise<void> {
  const result = await inputs
    .run(piInstallCommand(inputs.platform), { timeoutMs: 10 * 60_000, env: inputs.environment })
    .catch((error: unknown) => {
      throw new SetupError("failed", error instanceof Error ? error.message : String(error));
    });
  if (result.exitCode === 0) return;
  const words = `${result.stderr}\n${result.stdout}`.trim().split("\n").at(-1)?.slice(0, 300) ?? "";
  const network = /could not resolve|timed out|connection|network|unable to connect|ssl/i.test(words);
  throw new SetupError(network ? "network" : "failed", words);
}

// How long pi thinks by itself, from its settings.
export function usualThinking(settings: string | null): string {
  try {
    const own = (JSON.parse(settings ?? "null") as { defaultThinkingLevel?: unknown } | null)
      ?.defaultThinkingLevel;
    if (typeof own === "string" && /^[a-z]+$/.test(own)) return own;
  } catch {
    // A file that pi cannot read either.
  }
  return "medium";
}
