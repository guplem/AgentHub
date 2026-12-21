// The `agy` program on this computer: its install, its version and its login. Google's installer
// puts it in the person's own folder, with no administrator rights.
import type { EngineStatus } from "../../../shared/engine-setup.ts";
import { buildInfo } from "../../platform/build.ts";
import { CommandMissingError, type RunCommand } from "../../platform/command.ts";
import { RpcError } from "../../platform/json-rpc.ts";
import type { PipeProcessStarter } from "../../platform/pipe-process.ts";
import { readVersion, type InstallScripts } from "../installer.ts";
import { authenticationRequired, connectAcp, type AcpClient, type AcpHandlers } from "./acp.ts";

export const antigravityScripts: InstallScripts = {
  sh: "https://antigravity.google/cli/install.sh",
  ps1: "https://antigravity.google/cli/install.ps1",
  shell: "bash",
};

// Where the installer puts `agy.exe`, inside the person's local application data.
export const antigravityWindowsFolder = ["agy", "bin"] as const;

export interface ProgramOptions {
  readonly command: readonly string[];
  readonly start: PipeProcessStarter;
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
}

export async function openAntigravity(
  options: ProgramOptions,
  handlers: Partial<AcpHandlers> = {},
  flags: readonly string[] = [],
): Promise<AcpClient> {
  const program = options.start([...options.command, "acp", ...flags], {
    cwd: options.cwd,
    environment: options.environment,
  });
  return connectAcp(program, { name: "agenthub", version: buildInfo().version }, handlers);
}

export interface DetectInputs extends Omit<ProgramOptions, "command"> {
  // The command that starts the program. Null: not installed.
  readonly command: readonly string[] | null;
  readonly run: RunCommand;
}

export async function detectAntigravity(inputs: DetectInputs): Promise<EngineStatus> {
  const none: EngineStatus = { installed: false, loggedIn: false, version: null };
  const { command } = inputs;
  if (command === null) return none;
  try {
    const [version, loggedIn] = await Promise.all([
      inputs.run([...command, "--version"], { timeoutMs: 15_000, env: inputs.environment }),
      hasLogin({ ...inputs, command }),
    ]);
    if (version.exitCode !== 0) return none;
    return { installed: true, loggedIn, version: readVersion(version.stdout) };
  } catch (error) {
    if (error instanceof CommandMissingError) return none;
    throw error;
  }
}

// Asked over ACP itself, since `agy login --status` talks about another kind of login.
async function hasLogin(options: ProgramOptions): Promise<boolean> {
  const client = await openAntigravity(options);
  try {
    await client.listSessions();
    return true;
  } catch (error) {
    if (error instanceof RpcError && error.code === authenticationRequired) return false;
    throw error;
  } finally {
    void client.close(1_000);
  }
}
