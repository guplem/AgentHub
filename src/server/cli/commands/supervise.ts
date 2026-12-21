import { readConfig } from "../../config.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { acquireInstanceLock, InstanceLockedError } from "../../platform/instance-lock.ts";
import { requestLocal } from "../../platform/local-server.ts";
import { openLogFile } from "../../platform/log-file.ts";
import { systemLongProcessStarter } from "../../platform/long-process.ts";
import { superviseServer } from "../../platform/supervisor.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";

// How long the server gets to stop by itself before a hard stop.
const stopTimeoutMs = 15_000;

export const command: Command = {
  name: "supervise",
  summary: "Run Agent Hub and start it again after a crash. The start at login uses it.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    const paths = agenthubPaths(config.home);
    const log = openLogFile(paths.logFile);
    const system = context.system;
    // One supervisor per home: a second one would only start a server that stops at once.
    const lock = await acquireInstanceLock(paths.supervisorLockFile, {
      pid: system.pid,
      bootId: system.bootId,
      isProcessAlive: system.isProcessAlive,
      sleep: system.sleep,
    }).catch((error: unknown) => {
      if (error instanceof InstanceLockedError) return null;
      throw error;
    });
    if (lock === null) {
      log.line("Another supervisor runs for this home, so this one ends.");
      log.close();
      return exitCodes.secondInstance;
    }
    const supervisor = superviseServer({
      command: [...system.self, "run"],
      cwd: config.home,
      environment: Object.fromEntries(
        Object.entries(context.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
      ),
      start: systemLongProcessStarter,
      outputFd: log.fd,
      now: () => Date.now(),
      sleep: system.sleep,
      log: log.line,
      stopTimeoutMs,
      pid: system.pid,
      // Windows has no gentle signal for another process: the server stops itself on request.
      // The port can change while the supervisor runs, so it is read again here.
      askStop: async () => {
        await requestLocal(readConfig(context.env).port, "quit");
      },
    });
    const onSignal = (): void => {
      supervisor.stop();
    };
    process.on("SIGINT", onSignal);
    process.on("SIGTERM", onSignal);
    try {
      const code = await supervisor.done;
      log.line(`The supervisor ends with code ${String(code)}.`);
      return code;
    } finally {
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
      lock.release();
      log.close();
    }
  },
};
