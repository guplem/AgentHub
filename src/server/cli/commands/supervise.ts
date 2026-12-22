import { statSync } from "node:fs";
import { readConfig } from "../../config.ts";
import { startSupervisorInBackground } from "../../platform/background.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { acquireInstanceLock, InstanceLockedError } from "../../platform/instance-lock.ts";
import { readLocalStatus, requestLocal } from "../../platform/local-server.ts";
import { launchdExitCode, launchdVariable } from "../../platform/launchd.ts";
import { openLogFile, type LogFile } from "../../platform/log-file.ts";
import { systemLongProcessStarter } from "../../platform/long-process.ts";
import {
  clearSupervisorRequests,
  markParked,
  requestReader,
  type SupervisorAction,
} from "../../platform/supervisor-request.ts";
import { superviseServer, type Supervisor } from "../../platform/supervisor.ts";
import { readStartProblem } from "../../platform/start-problem.ts";
import type { TrayPhase } from "../../platform/tray/view.ts";
import { agenthubHome, agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { orphanLook, stopOrphan } from "../orphan.ts";
import { startSupervisorTray } from "../supervise-tray.ts";

// How long the server gets to stop by itself before a hard stop.
const stopTimeoutMs = 15_000;
const requestPollMs = 1_000;

// A sleep that a stop can end early, so the supervisor never waits out a crash delay to exit.
function cancellableSleep(): { sleep: (ms: number) => Promise<void>; cancel: () => void } {
  const timers = new Map<ReturnType<typeof setTimeout>, () => void>();
  return {
    sleep: (ms) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve();
        }, ms);
        timers.set(timer, resolve);
      }),
    cancel: () => {
      for (const [timer, resolve] of timers) {
        clearTimeout(timer);
        resolve();
      }
      timers.clear();
    },
  };
}

// What the icon shows while the supervisor waits: the taken port, or an error.
function parkedPhase(code: number, problemFile: string, context: CliContext): TrayPhase {
  if (code !== exitCodes.portTaken) return { kind: "failed" };
  return { kind: "port_taken", port: readStartProblem(problemFile)?.port ?? readConfig(context.env).port };
}

// The server stops for good on a clean stop (0) and a second instance (3). After bad settings
// (2) or a taken port (5), the supervisor parks: a restart request, such as from `agenthub port
// next` or the tray, starts the server again.
function parks(code: number): boolean {
  return code === exitCodes.badConfig || code === exitCodes.portTaken;
}

// The size and time of the program file, for a binary; null when it runs from the source.
function programIdentity(self: readonly string[]): string | null {
  const [path] = self;
  if (self.length !== 1 || path === undefined) return null;
  try {
    const stat = statSync(path);
    return `${String(stat.size)}:${String(stat.mtimeMs)}`;
  } catch {
    return null;
  }
}

function programChanged(self: readonly string[], atStart: string | null): boolean {
  return atStart !== null && programIdentity(self) !== atStart;
}

async function superviseUntilDone(context: CliContext, log: LogFile): Promise<number> {
  const system = context.system;
  const programAtStart = programIdentity(system.self);
  const sleeper = cancellableSleep();
  const state: {
    supervisor: Supervisor | null;
    quit: boolean;
    wake: PromiseWithResolvers<SupervisorAction>;
  } = { supervisor: null, quit: false, wake: Promise.withResolvers() };
  // Windows and macOS: the start at login has no window, so the icon is the only sign of life.
  const tray = startSupervisorTray(context, {
    restart: () => {
      onRequest("restart");
    },
    quit: () => {
      onRequest("stop");
    },
    log: log.line,
  });
  function onRequest(action: SupervisorAction): void {
    log.line(`The supervisor got a ${action} request.`);
    // A restart after Quit changes nothing: the supervisor ends.
    if (state.quit) return;
    // The icon shows the change at once: the old server can take a while to stop.
    tray?.setPhase(action === "stop" ? { kind: "stopped" } : { kind: "starting" });
    if (action === "stop") {
      state.quit = true;
      state.supervisor?.stop();
      sleeper.cancel();
    } else state.supervisor?.restart();
    state.wake.resolve(action);
  }
  const paths = agenthubPaths(agenthubHome(context.env));
  // A request from before this supervisor started is not for it.
  clearSupervisorRequests(paths.supervisorRequests);
  markParked(paths.supervisorRequests, false);
  const requests = requestReader(paths.supervisorRequests);
  const poll = setInterval(() => {
    for (const action of requests.take()) onRequest(action);
  }, requestPollMs);
  const onSignal = (): void => {
    onRequest("stop");
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  try {
    for (;;) {
      state.supervisor = superviseServer({
        command: [...system.self, "run"],
        cwd: paths.home,
        environment: Object.fromEntries(
          Object.entries(context.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
        ),
        start: systemLongProcessStarter,
        outputFd: log.fd,
        now: () => Date.now(),
        sleep: sleeper.sleep,
        log: log.line,
        stopTimeoutMs,
        pid: system.pid,
        // Windows has no gentle signal for another process: the server stops itself on request.
        // Only the server that this supervisor started: the port may now belong to another one.
        askStop: async (pid) => {
          const port = readConfig(context.env).port;
          if ((await readLocalStatus(port, 2_000))?.pid === pid) await requestLocal(port, "quit");
        },
        // The icon shows a start until the server answers, and the wait after a crash.
        // After an update of this very program, the supervisor itself must run the new one too.
        endOnRestart: () => programChanged(system.self, programAtStart),
        onPhase: (phase) => {
          tray?.setPhase(
            phase.kind === "started" ? { kind: "starting" } : { kind: "waiting", afterMs: phase.afterMs },
          );
        },
      });
      const code = await state.supervisor.done;
      state.supervisor = null;
      if (state.quit) return exitCodes.clean;
      if (!parks(code)) return code;
      log.line(`The server stopped with code ${String(code)}. The supervisor waits for a restart request.`);
      state.wake = Promise.withResolvers();
      tray?.setPhase(parkedPhase(code, paths.startProblemFile, context));
      markParked(paths.supervisorRequests, true);
      const action = await state.wake.promise;
      markParked(paths.supervisorRequests, false);
      if (action === "stop") return exitCodes.clean;
    }
  } finally {
    clearInterval(poll);
    await tray?.close();
    markParked(paths.supervisorRequests, false);
    sleeper.cancel();
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }
}

const isLaunchd = (context: CliContext): boolean => context.env[launchdVariable] === "1";

async function supervise(context: CliContext): Promise<number> {
  // The log opens first: the start at login has no window, so even a settings error goes there.
  const paths = agenthubPaths(agenthubHome(context.env));
  const log = openLogFile(paths.logFile);
  try {
    readConfig(context.env);
  } catch (error) {
    log.line(`The settings are wrong: ${error instanceof Error ? error.message : String(error)}`);
    log.close();
    return exitCodes.badConfig;
  }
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
  try {
    if (isLaunchd(context) && (await stopOrphan(orphanLook(context))))
      log.line("The server of a supervisor that crashed stopped.");
    const code = await superviseUntilDone(context, log);
    log.line(`The supervisor ends with code ${String(code)}.`);
    if (code !== exitCodes.restart) return code;
    // An update replaced the program: a new supervisor runs it. systemd and launchd start one by
    // themselves on this code; elsewhere this supervisor starts it, once its lock is free.
    if (context.env["AGENTHUB_SYSTEMD"] === "1" || isLaunchd(context)) return code;
    lock.release();
    const started = await startSupervisorInBackground(
      system.self,
      system.platform,
      context.env,
      system.spawn,
    ).catch(() => false);
    log.line(started ? "A new supervisor starts the updated program." : "The new supervisor did not start.");
    return started ? exitCodes.clean : exitCodes.crash;
  } finally {
    lock.release();
    log.close();
  }
}

export const command: Command = {
  name: "supervise",
  summary: "Run Agent Hub and start it again after a crash. The start at login uses it.",
  run: async (context) => {
    const code = await supervise(context);
    return isLaunchd(context) ? launchdExitCode(code) : code;
  },
};
