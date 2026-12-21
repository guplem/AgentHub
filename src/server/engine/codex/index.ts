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

export function createCodexEngine(deps: CodexDependencies): EnginePort {
  const { environment, platform } = deps;
  return {
    name: "codex",
    runTurn: (request) =>
      runCodexTurn(request, { command: deps.locate(), start: deps.start, platform, environment }),
    setup: {
      detect: () => detectCodex({ command: deps.locate(), run: deps.run, environment }),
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
            hasBrowser:
              platform !== "linux" ||
              environment["DISPLAY"] !== undefined ||
              environment["WAYLAND_DISPLAY"] !== undefined,
          },
          show,
          signal,
        ),
      logout: async () => {
        const command = deps.locate();
        if (command !== null) await deps.run([...command, "logout"], { timeoutMs: 30_000, env: environment });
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
