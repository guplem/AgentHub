// The Pi engine: `pi --mode rpc`, for OpenRouter and API keys and pi's own account logins. Pi has
// no permission questions; Agent Hub's extension asks before each tool call (`extensions.ts`).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readConfig, type Env } from "../../config.ts";
import type { EnginePort } from "../../../shared/engine-port.ts";
import { runCommand, type RunCommand } from "../../platform/command.ts";
import { startTerminal, type TerminalStarter } from "../../platform/terminal.ts";
import { createLoginMemory } from "../login-memory.ts";
import type { EngineAdapter } from "../registry.ts";
import { approvalExtension, loginExtension, questionExtension } from "./extensions.ts";
import { installPiOnMac } from "./install-mac.ts";
import { startPiLogin } from "./login.ts";
import { piLogout } from "./logout.ts";
import { startPi, type PiStarter } from "./process.ts";
import { installPi, locatePi, piAgentFolder, readPiLogin, readVersion, usualThinking } from "./program.ts";
import { runPiTurn } from "./turn.ts";

export interface PiDependencies {
  readonly environment: Readonly<Record<string, string>>;
  readonly platform: NodeJS.Platform;
  readonly homeFolder: string;
  // Agent Hub's own folder for pi: the extensions and the conversations.
  readonly workFolder: string;
  readonly locate: () => string | null;
  readonly run: RunCommand;
  readonly start: PiStarter;
  // For the installer on a Mac. A test gives its own.
  readonly terminal?: TerminalStarter;
  readonly readLogin: () => string | null;
  // The text of pi's own settings.
  readonly readSettings: () => string | null;
}

// Writes a file only when its text changed, and gives its path.
function written(folder: string, name: string, text: string): string {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, name);
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
  return file;
}

export function createPiEngine(deps: PiDependencies): EnginePort {
  const command = (): string[] | null => {
    const program = deps.locate();
    return program === null ? null : [program];
  };
  const extensions = join(deps.workFolder, "extensions");
  const sessionsFolder = join(deps.workFolder, "sessions");
  const memory = createLoginMemory();
  return {
    name: "pi",
    runTurn: (request) => {
      mkdirSync(sessionsFolder, { recursive: true });
      const events = runPiTurn(request, {
        command: command(),
        start: deps.start,
        sessionsFolder,
        environment: deps.environment,
        platform: deps.platform,
        usualThinking: () => usualThinking(deps.readSettings()),
        extensionFiles: () => ({
          approval: written(extensions, "agenthub-approval.ts", approvalExtension),
          question: written(extensions, "agenthub-questions.ts", questionExtension),
        }),
      });
      return memory.turn(events);
    },
    setup: {
      detect: async () => {
        const program = deps.locate();
        if (program === null) return { installed: false, loggedIn: false, version: null };
        const result = await deps
          .run([program, "--version"], { timeoutMs: 15_000, env: deps.environment })
          .catch(() => ({ exitCode: 1, stdout: "", stderr: "" }));
        if (result.exitCode !== 0) return { installed: false, loggedIn: false, version: null };
        return memory.status({
          installed: true,
          loggedIn: readPiLogin(deps.readLogin()),
          version: readVersion(result.stdout),
        });
      },
      install: async (progress) => {
        progress({ phase: "downloading", percent: null });
        const { platform, run, environment, homeFolder } = deps;
        if (platform === "darwin")
          await installPiOnMac({ homeFolder, environment, start: deps.terminal ?? startTerminal });
        else await installPi({ platform, run, environment });
        progress({ phase: "checking", percent: null });
      },
      login: (show, signal) =>
        startPiLogin(
          {
            command: command(),
            start: deps.start,
            loginExtensionFile: () => written(extensions, "agenthub-login.ts", loginExtension),
            cwd: deps.homeFolder,
            environment: deps.environment,
          },
          memory.login(show),
          signal,
        ),
      logout: async () => {
        const program = command();
        if (program === null) return;
        await piLogout({
          command: program,
          start: deps.start,
          loginExtensionFile: () => written(extensions, "agenthub-login.ts", loginExtension),
          cwd: deps.homeFolder,
          environment: deps.environment,
        });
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
  name: "pi",
  create: (env) => {
    const platform = process.platform;
    const homeFolder = homedir();
    const environment = stringsOf(env);
    const places = {
      platform,
      homeFolder,
      environment,
      which: (name: string) => Bun.which(name),
      exists: existsSync,
    };
    const own = (name: string): string | null => {
      try {
        return readFileSync(join(piAgentFolder(places), name), "utf8");
      } catch {
        return null;
      }
    };
    return createPiEngine({
      environment,
      platform,
      homeFolder,
      workFolder: join(readConfig(env).home, "engines", "pi"),
      locate: () => locatePi(places),
      run: runCommand,
      start: startPi,
      readLogin: () => own("auth.json"),
      readSettings: () => own("settings.json"),
    });
  },
};
