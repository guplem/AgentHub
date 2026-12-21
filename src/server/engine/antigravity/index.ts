// The Antigravity engine: turns through `agy acp`, the Agent Client Protocol server of the installed
// `agy` program, which keeps its own login. Google's Antigravity terms (section 6) permit another
// interface over the unmodified program through this protocol.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import type { Env } from "../../config.ts";
import type { EnginePort } from "../../../shared/engine-port.ts";
import { SetupError } from "../../../shared/engine-setup.ts";
import { runCommand, type RunCommand } from "../../platform/command.ts";
import { startPipeProcess, type PipeProcessStarter } from "../../platform/pipe-process.ts";
import { locateProgram, runInstaller } from "../installer.ts";
import { createLoginMemory } from "../login-memory.ts";
import type { EngineAdapter } from "../registry.ts";
import { startGoogleLogin } from "./login.ts";
import {
  antigravityScripts,
  antigravityWindowsFolder,
  detectAntigravity,
  openAntigravity,
} from "./program.ts";
import { runAntigravityTurn } from "./turn.ts";

export interface AntigravityDependencies {
  readonly environment: Readonly<Record<string, string>>;
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  // The command that starts the program, read at each use: the page may install it while Agent Hub
  // runs. Null: not installed.
  readonly locate: () => readonly string[] | null;
  readonly run: RunCommand;
  readonly start: PipeProcessStarter;
}

export function createAntigravityEngine(deps: AntigravityDependencies): EnginePort {
  const { environment, platform, start, homeFolder } = deps;
  const memory = createLoginMemory();
  const program = { start, environment, cwd: homeFolder };
  return {
    name: "antigravity",
    runTurn: (request) =>
      memory.turn(runAntigravityTurn(request, { command: deps.locate(), start, platform, environment })),
    setup: {
      detect: async () =>
        memory.status(await detectAntigravity({ ...program, command: deps.locate(), run: deps.run })),
      install: async (progress) => {
        progress({ phase: "downloading", percent: null });
        await runInstaller({ platform, run: deps.run, environment }, antigravityScripts);
        progress({ phase: "checking", percent: null });
        if (deps.locate() === null)
          throw new SetupError("failed", "The program was not found after the install.");
      },
      login: (show, signal) =>
        startGoogleLogin({ ...program, command: deps.locate() }, memory.login(show), signal),
      logout: async () => {
        const command = deps.locate();
        if (command === null) return;
        const client = await openAntigravity({ ...program, command });
        await client.logout().finally(() => void client.close(1_000));
      },
    },
  };
}

export const adapter: EngineAdapter = {
  name: "antigravity",
  create: (env: Env) => {
    const platform = process.platform;
    const homeFolder = homedir();
    const environment = Object.fromEntries(
      Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    return createAntigravityEngine({
      environment,
      platform,
      homeFolder,
      locate: () => {
        const found = locateProgram(
          { platform, homeFolder, environment, which: (name) => Bun.which(name), exists: existsSync },
          "agy",
          antigravityWindowsFolder,
        );
        return found === null ? null : [found];
      },
      run: runCommand,
      start: startPipeProcess,
    });
  },
};
