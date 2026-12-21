// The `codex` program on this computer: its install, its version and its login. OpenAI's installer
// puts it in the person's own folder, with no administrator rights.
import type { EngineStatus } from "../../../shared/engine-setup.ts";
import { CommandMissingError, type RunCommand } from "../../platform/command.ts";
import { readVersion, type InstallScripts } from "../installer.ts";

export const codexScripts: InstallScripts = {
  sh: "https://chatgpt.com/codex/install.sh",
  ps1: "https://chatgpt.com/codex/install.ps1",
  shell: "sh",
};

// The installer asks nothing with this variable.
export const codexInstallEnvironment = { CODEX_NON_INTERACTIVE: "1" };

// Where the installer puts `codex.exe`, inside the person's local application data.
export const codexWindowsFolder = ["Programs", "OpenAI", "Codex", "bin"] as const;

export interface DetectInputs {
  // The command that starts the program. Null: not installed.
  readonly command: readonly string[] | null;
  readonly run: RunCommand;
  readonly environment: Readonly<Record<string, string>>;
}

export async function detectCodex(inputs: DetectInputs): Promise<EngineStatus> {
  const none: EngineStatus = { installed: false, loggedIn: false, version: null };
  if (inputs.command === null) return none;
  const options = { timeoutMs: 15_000, env: inputs.environment };
  try {
    // `codex login status` ends with 0 when a login is stored, else with 1.
    const [version, login] = await Promise.all([
      inputs.run([...inputs.command, "--version"], options),
      inputs.run([...inputs.command, "login", "status"], options),
    ]);
    if (version.exitCode !== 0) return none;
    return { installed: true, loggedIn: login.exitCode === 0, version: readVersion(version.stdout) };
  } catch (error) {
    if (error instanceof CommandMissingError) return none;
    throw error;
  }
}
