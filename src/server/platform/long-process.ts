// The seam for a child that runs for days, such as the server under its supervisor. It has no run
// timeout: the caller bounds each wait instead, and every stop is bounded.
import { killProcessTree, signalGroup } from "./process-tree.ts";

export interface LongProcess {
  readonly pid: number;
  // The exit code. A process that a signal ended gets 128 plus the signal number.
  readonly exited: Promise<number>;
  // Asks the process and its children to stop, and stops them hard after the timeout. Waits at
  // most about twice the timeout.
  stop(timeoutMs: number): Promise<void>;
}

export interface LongProcessOptions {
  readonly cwd: string;
  // The whole environment of the child.
  readonly environment: Readonly<Record<string, string>>;
  // An open file for the child's output, or null to share the supervisor's own.
  readonly outputFd: number | null;
}

export type LongProcessStarter = (command: readonly string[], options: LongProcessOptions) => LongProcess;

export const systemLongProcessStarter: LongProcessStarter = (command, options) => {
  const output = options.outputFd ?? "inherit";
  const linux = process.platform !== "win32";
  const child = Bun.spawn([...command], {
    cwd: options.cwd,
    env: { ...options.environment },
    // The start at login has no input. A pipe that nobody reads would block the child.
    stdin: "ignore",
    stdout: output,
    stderr: output,
    // Its own process group on Linux, so a stop reaches the engines it started too.
    detached: linux,
  });
  const exited = child.exited;
  const ended = (): boolean => child.exitCode !== null || child.signalCode !== null;
  return {
    pid: child.pid,
    exited,
    stop: async (timeoutMs) => {
      if (ended()) return;
      // Windows has no gentle signal for another process: the supervisor asks the server through
      // its API first, then waits here.
      if (linux) signalGroup(child.pid, "SIGTERM");
      const stopped = await Promise.race([exited.then(() => true), Bun.sleep(timeoutMs).then(() => false)]);
      if (stopped) return;
      await killProcessTree(child.pid);
      // A hard stop can fail too, so even this wait has a bound.
      await Promise.race([exited, Bun.sleep(timeoutMs)]);
    },
  };
};
