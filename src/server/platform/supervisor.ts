/**
 * The supervisor: `agenthub supervise` runs the server (`agenthub run`) as a child and starts it
 * again after a crash, at once after an update or a restart request, and never after bad settings,
 * a second instance or a taken port. The start at login runs it on Windows and Linux.
 */
import { exitCodes } from "./exit-codes.ts";
import type { LongProcess, LongProcessStarter } from "./long-process.ts";

/**
 * The supervisor sets its pid in this variable for the server, as systemd sets INVOCATION_ID.
 * An update then exits 4 for the supervisor, and Agent Hub starts no copy that nobody supervises.
 * With a pid, a server whose supervisor has ended can see that nobody would restart it.
 */
export const supervisedVariable = "AGENTHUB_SUPERVISED";

export type RestartDecision =
  | { readonly kind: "stop"; readonly exitCode: number }
  | { readonly kind: "restart"; readonly afterMs: number; readonly crash: boolean };

const firstCrashDelayMs = 5_000;
const askAgainMs = 500;
/** The longest wait, so that the server always starts again within a minute of a crash. */
const longestCrashDelayMs = 30_000;
/** A run this long shows that the server works again, so the next crash waits the shortest time. */
const healthyRunMs = 10 * 60_000;

/**
 * What to do when the server exits, after `crashes` crashes in a row. It matches the systemd unit:
 * 2, 3 and 5 never restart, because a restart cannot fix them.
 */
export function restartDecision(exitCode: number, crashes: number): RestartDecision {
  if (
    exitCode === exitCodes.clean ||
    exitCode === exitCodes.badConfig ||
    exitCode === exitCodes.secondInstance ||
    exitCode === exitCodes.portTaken
  )
    return { kind: "stop", exitCode };
  if (exitCode === exitCodes.restart) return { kind: "restart", afterMs: 0, crash: false };
  const afterMs = Math.min(firstCrashDelayMs * 2 ** Math.min(crashes, 10), longestCrashDelayMs);
  return { kind: "restart", afterMs, crash: true };
}

export interface SupervisorOptions {
  /** The command that runs the server: `agenthub run`. */
  readonly command: readonly string[];
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
  // The open file that receives the output of the server, asked at each start, or none.
  readonly outputFd?: () => number | null;
  readonly start: LongProcessStarter;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (message: string) => void;
  /** How long the server gets to stop by itself before a hard stop. */
  readonly stopTimeoutMs: number;
  /** The supervisor's own pid. */
  readonly pid: number;
  /**
   * Asks the running server to stop by itself, before the bounded stop. Windows has no gentle
   * signal for another process, so there the supervisor asks through its local API. True when the
   * server took it: a server that is slow for a moment gets asked again.
   */
  readonly askStop?: (pid: number) => Promise<boolean>;
  /** Is called at each start of the server, and at each wait after a crash, such as for the Windows tray icon. */
  readonly onPhase?: (phase: SupervisorPhase) => void;
  // Asked when the server exits to restart, such as after an update. True ends the supervisor
  // with the restart code instead, so that a new supervisor runs the new program too.
  readonly endOnRestart?: () => boolean;
}

export type SupervisorPhase =
  { readonly kind: "started" } | { readonly kind: "waiting"; readonly afterMs: number };

export interface Supervisor {
  /** The supervisor's exit code: the server's own when it stops for good, 0 after a stop. */
  readonly done: Promise<number>;
  /** Stops the server and the supervisor. The server does not start again. */
  stop(): void;
  /** Stops the server and starts it again at once, also during the wait after a crash. */
  restart(): void;
}

/**
 * Runs the server, and starts it again after a crash or an update. It restarts it after any number
 * of crashes. The person is often away, on the phone: the server must come back by itself.
 */
export function superviseServer(options: SupervisorOptions): Supervisor {
  const state: {
    stopping: boolean;
    restarting: boolean;
    child: LongProcess | null;
    // The child's stop is bounded, but its exit may never come: this ends the wait for it.
    runEnded: PromiseWithResolvers<number> | null;
    // Ends the wait after a crash.
    wake: PromiseWithResolvers<undefined> | null;
  } = { stopping: false, restarting: false, child: null, runEnded: null, wake: null };
  // Functions, so the loop reads a stop or a restart that happens while it awaits.
  const isStopping = (): boolean => state.stopping;
  const isRestarting = (): boolean => state.restarting;
  const environment = { ...options.environment, [supervisedVariable]: String(options.pid) };

  const askToStop = async (child: LongProcess): Promise<void> => {
    if (options.askStop === undefined) return;
    while (state.child === child && !(await options.askStop(child.pid).catch(() => false)))
      await options.sleep(askAgainMs);
  };

  const stopChild = (): void => {
    const { child, runEnded } = state;
    if (child === null) return;
    void askToStop(child);
    void child
      .stop(options.stopTimeoutMs)
      .catch((error: unknown) => {
        options.log(
          `The server could not be stopped: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => {
        runEnded?.resolve(exitCodes.clean);
      });
  };

  const done = (async () => {
    let crashes = 0;
    for (;;) {
      const startedAt = options.now();
      const runEnded = Promise.withResolvers<number>();
      state.runEnded = runEnded;
      let exitCode: number;
      try {
        state.child = options.start(options.command, {
          cwd: options.cwd,
          environment,
          outputFd: options.outputFd?.() ?? null,
        });
        options.onPhase?.({ kind: "started" });
        exitCode = await Promise.race([state.child.exited, runEnded.promise]);
      } catch (error) {
        options.log(`The server could not start: ${error instanceof Error ? error.message : String(error)}`);
        exitCode = exitCodes.crash;
      }
      state.child = null;
      if (isStopping()) return exitCodes.clean;
      if (isRestarting()) {
        state.restarting = false;
        crashes = 0;
        options.log("The server restarts on request.");
        continue;
      }
      if (options.now() - startedAt >= healthyRunMs) crashes = 0;
      const decision = restartDecision(exitCode, crashes);
      if (decision.kind === "stop") return decision.exitCode;
      if (exitCode === exitCodes.restart && options.endOnRestart?.() === true) return exitCodes.restart;
      if (decision.crash) {
        crashes += 1;
        options.onPhase?.({ kind: "waiting", afterMs: decision.afterMs });
      }
      options.log(
        decision.crash
          ? `The server stopped with exit code ${String(exitCode)}. It starts again in ${String(decision.afterMs / 1000)} s.`
          : "The server stopped to restart. It starts again now.",
      );
      const wake = Promise.withResolvers<undefined>();
      state.wake = wake;
      await Promise.race([options.sleep(decision.afterMs), wake.promise]);
      state.wake = null;
      if (isStopping()) return exitCodes.clean;
      if (isRestarting()) {
        state.restarting = false;
        crashes = 0;
      }
    }
  })();

  return {
    done,
    stop: () => {
      if (state.stopping) return;
      state.stopping = true;
      state.wake?.resolve(undefined);
      stopChild();
    },
    restart: () => {
      if (state.stopping || state.restarting) return;
      state.restarting = true;
      state.wake?.resolve(undefined);
      stopChild();
    },
  };
}

// True while the supervisor that started this process still runs: only then does a restart come back.
export function isSupervised(
  env: Readonly<Record<string, string | undefined>>,
  isAlive: (pid: number) => boolean,
): boolean {
  const pid = Number(env[supervisedVariable]);
  return Number.isSafeInteger(pid) && pid > 0 && isAlive(pid);
}
