// The ChatGPT engine: turns through `codex app-server`, OpenAI's interface for custom clients, with
// the installed `codex` program, which keeps its own login.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import type { Env } from "../../config.ts";
import type { EnginePort } from "../../../shared/engine-port.ts";
import { SetupError } from "../../../shared/engine-setup.ts";
import { runCommand, type RunCommand } from "../../platform/command.ts";
import { startPipeProcess, type PipeProcessStarter } from "../../platform/pipe-process.ts";
import { locateProgram, runInstaller } from "../installer.ts";
import { createLoginMemory } from "../login-memory.ts";
import { runLogout } from "../logout.ts";
import type { EngineAdapter } from "../registry.ts";
import { startChatGptLogin } from "./login.ts";
import { codexInstallEnvironment, codexScripts, codexWindowsFolder, detectCodex } from "./program.ts";
import { runCodexTurn } from "./turn.ts";

export interface CodexDependencies {
  readonly environment: Readonly<Record<string, string>>;
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  // The command that starts the program, read at each use: the page may install it while Agent Hub
  // runs. Null: not installed.
  readonly locate: () => readonly string[] | null;
  readonly run: RunCommand;
  readonly start: PipeProcessStarter;
}

// Agent Hub starts at sign-in before the desktop is ready, so its own environment can miss the
// screen: systemd knows it later.
async function hasDesktop(deps: CodexDependencies): Promise<boolean> {
  if (deps.platform !== "linux") return true;
  if (deps.environment["DISPLAY"] !== undefined || deps.environment["WAYLAND_DISPLAY"] !== undefined)
    return true;
  const shown = await deps
    .run(["systemctl", "--user", "show-environment"], { timeoutMs: 5_000, env: deps.environment })
    .catch(() => null);
  return /^(?:WAYLAND_)?DISPLAY=./m.test(shown?.stdout ?? "");
}

export function createCodexEngine(deps: CodexDependencies): EnginePort {
  const { environment, platform } = deps;
  const memory = createLoginMemory();
  return {
    name: "codex",
    runTurn: (request) =>
      memory.turn(
        runCodexTurn(request, { command: deps.locate(), start: deps.start, platform, environment }),
      ),
    setup: {
      detect: async () =>
        memory.status(await detectCodex({ command: deps.locate(), run: deps.run, environment })),
      install: async (progress) => {
        progress({ phase: "downloading", percent: null });
        const env = { ...environment, ...codexInstallEnvironment };
        await runInstaller({ platform, run: deps.run, environment: env }, codexScripts);
        progress({ phase: "checking", percent: null });
        if (deps.locate() === null)
          throw new SetupError("failed", "The program was not found after the install.");
      },
      login: (show, signal) =>
        startChatGptLogin(
          {
            command: deps.locate(),
            start: deps.start,
            cwd: deps.homeFolder,
            environment,
            hasBrowser: () => hasDesktop(deps),
          },
          memory.login(show),
          signal,
        ),
      logout: async () => {
        const command = deps.locate();
        if (command !== null) await runLogout(deps.run, [...command, "logout"], environment);
      },
    },
  };
}

export const adapter: EngineAdapter = {
  name: "codex",
  create: (env: Env) => {
    const platform = process.platform;
    const homeFolder = homedir();
    const environment = Object.fromEntries(
      Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    return createCodexEngine({
      environment,
      platform,
      homeFolder,
      locate: () => {
        const program = locateProgram(
          { platform, homeFolder, environment, which: (name) => Bun.which(name), exists: existsSync },
          "codex",
          codexWindowsFolder,
        );
        return program === null ? null : [program];
      },
      run: runCommand,
      start: startPipeProcess,
    });
  },
};
