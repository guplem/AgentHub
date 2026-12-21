import { startApp, type RunningApp } from "../../app.ts";
import { ConfigError, readConfig, type AppConfig } from "../../config.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { acquireInstanceLock, InstanceLockedError, type InstanceLock } from "../../platform/instance-lock.ts";
import { localUrl } from "../../platform/local-server.ts";
import { clearStartProblem, writeStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { messages } from "../messages/run.ts";

function portInUse(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "EADDRINUSE";
}

type Say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>) => string;

async function startServer(
  context: CliContext,
  config: AppConfig,
  say: Say,
  onExitRequest: (reason: "quit" | "restart") => void,
): Promise<RunningApp | number> {
  const paths = agenthubPaths(config.home);
  try {
    return await startApp({
      env: context.env,
      build: context.build,
      onExitRequest,
      ...(context.webPage === undefined ? {} : { webPage: context.webPage }),
      ...(context.webFiles === undefined ? {} : { webFiles: context.webFiles }),
    });
  } catch (error) {
    if (portInUse(error)) {
      // The start at login has no window: the tray and `agenthub status` read this file.
      await writeStartProblem(paths.startProblemFile, {
        kind: "port_taken",
        port: config.port,
        at: new Date().toISOString(),
      }).catch(() => undefined);
      context.err(`${say("portTaken", { port: config.port })}\n`);
      return exitCodes.portTaken;
    }
    context.err(`${say("failed", { reason: error instanceof Error ? error.message : String(error) })}\n`);
    return exitCodes.crash;
  }
}

// Runs until a signal, a quit or restart request, or the loss of the lock. Returns the exit code.
function waitForEnd(lockLost: Promise<void>, exitRequested: Promise<"quit" | "restart">): Promise<number> {
  return new Promise<number>((resolve) => {
    const onSignal = (): void => {
      resolve(exitCodes.clean);
    };
    process.once("SIGINT", onSignal);
    process.once("SIGTERM", onSignal);
    void exitRequested.then((reason) => {
      resolve(reason === "restart" ? exitCodes.restart : exitCodes.clean);
    });
    void lockLost.then(() => {
      resolve(exitCodes.secondInstance);
    });
  }).finally(() => {
    process.removeAllListeners("SIGINT");
    process.removeAllListeners("SIGTERM");
  });
}

export const command: Command = {
  name: "run",
  summary: "Start Agent Hub and serve the web app until it is stopped.",
  run: async (context) => {
    const say: Say = (key, values) => translate(messages, systemLanguage(context.env), key, values);
    let config: AppConfig;
    try {
      config = readConfig(context.env);
    } catch (error) {
      if (!(error instanceof ConfigError)) throw error;
      context.err(`${error.message}\n`);
      return exitCodes.badConfig;
    }
    const paths = agenthubPaths(config.home);
    const system = context.system;
    const lockLost = Promise.withResolvers<undefined>();
    let lock: InstanceLock;
    try {
      lock = await acquireInstanceLock(paths.lockFile, {
        pid: system.pid,
        bootId: system.bootId,
        isProcessAlive: system.isProcessAlive,
        sleep: system.sleep,
        onLost: () => {
          lockLost.resolve(undefined);
        },
      });
    } catch (error) {
      if (!(error instanceof InstanceLockedError)) throw error;
      context.err(`${say("secondInstance", { url: localUrl(config.port) })}\n`);
      return exitCodes.secondInstance;
    }
    const exitRequested = Promise.withResolvers<"quit" | "restart">();
    try {
      const app = await startServer(context, config, say, exitRequested.resolve);
      if (typeof app === "number") return app;
      clearStartProblem(paths.startProblemFile);
      context.out(`${say("running", { url: app.url })}\n`);
      const code = await waitForEnd(
        lockLost.promise.then(() => {
          context.err(`${say("lockLost")}\n`);
        }),
        exitRequested.promise,
      );
      await app.stop();
      return code;
    } finally {
      lock.release();
    }
  },
};
