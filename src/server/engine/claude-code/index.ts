// The Claude Code engine: turns through the Claude Agent SDK and the installed `claude` program,
// which keeps its own login. A turn runs on whatever login that program has: a Claude subscription,
// the Anthropic Console, an API key or a cloud provider. See `login.ts` for the login from the page.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Env } from "../../config.ts";
import type { EnginePort } from "../../../shared/engine-port.ts";
import { runCommand, type RunCommand } from "../../platform/command.ts";
import { startTerminal, type TerminalStarter } from "../../platform/terminal.ts";
import { createLoginMemory } from "../login-memory.ts";
import { runLogout } from "../logout.ts";
import type { EngineAdapter } from "../registry.ts";
import { startClaudeLogin } from "./login.ts";
import { detectClaude, installClaude, locateClaude } from "./program.ts";
import { runClaudeTurn, type QueryFunction } from "./turn.ts";

export interface ClaudeCodeDependencies {
  readonly environment: Readonly<Record<string, string>>;
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  // Finds the program, read at each use: the page may install it while Agent Hub runs.
  readonly locate: () => string | null;
  readonly run: RunCommand;
  readonly startTerminal: TerminalStarter;
  readonly query: QueryFunction;
}

export function createClaudeCodeEngine(deps: ClaudeCodeDependencies): EnginePort {
  const detect = (): ReturnType<typeof detectClaude> =>
    detectClaude({ program: deps.locate(), run: deps.run, environment: deps.environment });
  // A key that Anthropic took back still looks like a login to the program.
  const memory = createLoginMemory();
  return {
    name: "claude-code",
    runTurn: (request) =>
      memory.turn(
        runClaudeTurn(request, {
          program: deps.locate(),
          query: deps.query,
          platform: deps.platform,
          homeFolder: deps.homeFolder,
          environment: deps.environment,
        }),
      ),
    setup: {
      detect: async () => memory.status(await detect()),
      install: async (progress) => {
        progress({ phase: "downloading", percent: null });
        await installClaude({ platform: deps.platform, run: deps.run, environment: deps.environment });
        progress({ phase: "checking", percent: null });
      },
      login: (show, signal) =>
        startClaudeLogin(
          {
            start: deps.startTerminal,
            program: deps.locate(),
            cwd: deps.homeFolder,
            environment: deps.environment,
            loggedIn: async () => (await detect()).loggedIn,
          },
          memory.login(show),
          signal,
        ),
      logout: async () => {
        const program = deps.locate();
        if (program === null) return;
        await runLogout(deps.run, [program, "auth", "logout"], deps.environment);
      },
    },
  };
}

function stringsOf(env: Env): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) if (value !== undefined) result[key] = value;
  return result;
}

export const adapter: EngineAdapter = {
  name: "claude-code",
  create: (env) => {
    const platform = process.platform;
    const homeFolder = homedir();
    return createClaudeCodeEngine({
      environment: stringsOf(env),
      platform,
      homeFolder,
      locate: () =>
        locateClaude({ platform, homeFolder, which: (name) => Bun.which(name), exists: existsSync }),
      run: runCommand,
      startTerminal,
      query: (args) => query(args),
    });
  },
};
