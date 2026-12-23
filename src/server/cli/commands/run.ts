import { startApp, type RunningApp } from "../../app.ts";
import type { AppConfig } from "../../config.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { acquireInstanceLock, InstanceLockedError } from "../../platform/instance-lock.ts";
import { localUrl } from "../../platform/local-server.ts";
import { clearStartProblem, writeStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { joinAppList, menuEntry } from "../menu-entry.ts";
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
      context.err(
        `${say(config.portSource === "env" ? "portTakenEnv" : "portTaken", { port: config.port })}\n`,
      );
      return exitCodes.portTaken;
    }
    context.err(`${say("failed", { reason: error instanceof Error ? error.message : String(error) })}\n`);
    return exitCodes.crash;
  }
}

export const command: Command = {
  name: "run",
  summary: "Start Agent Hub and serve the web app until it is stopped.",
  run: async (context) => {
    const say: Say = (key, values) => translate(messages, systemLanguage(context.env), key, values);
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    // Listen for a stop from the first moment, so a Ctrl+C during the start still frees the lock.
    const end = Promise.withResolvers<number>();
    const onSignal = (): void => {
      end.resolve(exitCodes.clean);
    };
    process.on("SIGINT", onSignal);
    process.on("SIGTERM", onSignal);
    try {
      return await runServer(context, config, say, end);
    } finally {
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
    }
  },
};

async function runServer(
  context: CliContext,
  config: AppConfig,
  say: Say,
  end: PromiseWithResolvers<number>,
): Promise<number> {
  const paths = agenthubPaths(config.home);
  const system = context.system;
  let stopped = false;
  void end.promise.then(() => {
    stopped = true;
  });
  // A stop during the lock check ends it at once, so the process ends and the lock stays as it was.
  const sleep = (ms: number): Promise<void> =>
    Promise.race([
      system.sleep(ms),
      end.promise.then(() => {
        throw new Error("stopped during the lock check");
      }),
    ]);
  const acquiring = acquireInstanceLock(paths.lockFile, {
    pid: system.pid,
    bootId: system.bootId,
    isProcessAlive: system.isProcessAlive,
    sleep,
    onLost: () => {
      context.err(`${say("lockLost")}\n`);
      end.resolve(exitCodes.secondInstance);
    },
  });
  // A lock taken after the stop goes at once: nobody would release it.
  void acquiring.then(
    (taken) => {
      if (stopped) taken.release();
    },
    () => undefined,
  );
  const lock = await Promise.race([
    acquiring.catch((error: unknown) => {
      if (stopped) return exitCodes.clean;
      if (error instanceof InstanceLockedError) {
        context.err(`${say("secondInstance", { url: localUrl(config.port) })}\n`);
        return exitCodes.secondInstance;
      }
      context.err(`${say("failed", { reason: error instanceof Error ? error.message : String(error) })}\n`);
      return exitCodes.crash;
    }),
    end.promise,
  ]);
  if (typeof lock === "number") return lock;
  try {
    const app = await startServer(context, config, say, (reason) => {
      end.resolve(reason === "restart" ? exitCodes.restart : exitCodes.clean);
    });
    if (typeof app === "number") return app;
    clearStartProblem(paths.startProblemFile);
    context.out(`${say("running", { url: app.url })}\n`);
    // An installed copy that updated itself gets its entry in the Start menu here.
    void menuEntry(context)
      .ensure()
      .catch((error: unknown) => {
        context.err(`The entry in the Start menu was not made: ${String(error)}\n`);
      });
    void joinAppList(context).catch((error: unknown) => {
      context.err(`Agent Hub did not join the installed apps of Windows: ${String(error)}\n`);
    });
    const code = await end.promise;
    await app.stop();
    return code;
  } finally {
    lock.release();
  }
}
