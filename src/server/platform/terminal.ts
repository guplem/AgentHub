// Starts a program in a pseudo-terminal (a fake terminal that Agent Hub drives), so Agent Hub can
// read what it prints and type into it. Some logins, such as `claude auth login`, print nothing
// without a terminal. Windows and Linux. Adapted from Eva (guplem/eva, MIT).
import { killProcessTree } from "./process-tree.ts";

export interface TerminalOptions {
  readonly cwd: string;
  // The whole environment of the program.
  readonly environment: Readonly<Record<string, string>>;
  // After this time the program is stopped, whatever it does.
  readonly timeoutMs: number;
}

export interface TerminalProcess {
  // All the output so far, with the terminal codes still in it.
  output(): string;
  // The count of all output characters so far, also those that the cap on `output` dropped.
  received(): number;
  // Calls `listener` after each new piece of output. Returns the undo.
  onOutput(listener: () => void): () => void;
  // Types text into the terminal. `\r` is the Enter key.
  write(text: string): void;
  readonly exited: Promise<number>;
  stop(): void;
}

export type TerminalStarter = (command: readonly string[], options: TerminalOptions) => TerminalProcess;

// Wide, so that a long address stays on one line.
const size = { cols: 500, rows: 50 };
// A login prints little: keep only the last part of a program that prints much more.
const outputLimit = 200_000;

export class TerminalStartError extends Error {
  // True when the program could run, but the system gives no terminal for it.
  noTerminal?: true;
}

// A pseudo-terminal where the system gives one, else plain pipes: Bun documents its terminal for
// Linux and macOS only. A program in pipes may print less, so callers must cope with silence.
export const startTerminal: TerminalStarter = (command, options) => {
  try {
    return startInTerminal(command, options);
  } catch (error) {
    if (!(error instanceof TerminalStartError) || error.noTerminal !== true) throw error;
    return startInPipes(command, options);
  }
};

function startInTerminal(command: readonly string[], options: TerminalOptions): TerminalProcess {
  const decoder = new TextDecoder();
  const listeners = new Set<() => void>();
  let output = "";
  let received = 0;
  let child: Bun.Subprocess;
  try {
    child = Bun.spawn([...command], {
      cwd: options.cwd,
      env: { ...options.environment },
      windowsHide: true,
      terminal: {
        ...size,
        data: (_terminal, bytes) => {
          // `stream: true` keeps a character that a chunk boundary splits.
          const text = decoder.decode(bytes, { stream: true });
          received += text.length;
          output = (output + text).slice(-outputLimit);
          for (const listener of listeners) listener();
        },
      },
    });
  } catch (error) {
    const failure = new TerminalStartError(`Could not start ${command[0] ?? "the program"}.`, {
      cause: error,
    });
    // Bun refuses the terminal option on a system with no terminal for programs.
    if (process.platform === "win32") failure.noTerminal = true;
    throw failure;
  }
  if (child.terminal === undefined) {
    // This system gives no terminal: the program would wait in silence until the timeout.
    child.kill();
    const failure = new TerminalStartError("This system gives Agent Hub no terminal for the program.");
    failure.noTerminal = true;
    throw failure;
  }
  const stop = (): void => {
    if (child.exitCode === null && child.signalCode === null) void killProcessTree(child.pid);
  };
  const timer = setTimeout(stop, options.timeoutMs);
  const exited = child.exited.then((code) => {
    clearTimeout(timer);
    child.terminal?.close();
    return code;
  });
  return {
    output: () => output,
    received: () => received,
    onOutput: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    write: (text) => {
      // A closed terminal throws, and the program can end at any time.
      if (child.terminal?.closed === false) child.terminal.write(text);
    },
    exited,
    stop,
  };
}

export function startInPipes(command: readonly string[], options: TerminalOptions): TerminalProcess {
  const listeners = new Set<() => void>();
  let output = "";
  let received = 0;
  let child: Bun.Subprocess<"pipe", "pipe", "pipe">;
  try {
    child = Bun.spawn([...command], {
      cwd: options.cwd,
      env: { ...options.environment },
      windowsHide: true,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
      // Its own process group, so a stop reaches it. A terminal gives one by itself.
      detached: process.platform !== "win32",
    });
  } catch (error) {
    throw new TerminalStartError(`Could not start ${command[0] ?? "the program"}.`, { cause: error });
  }
  const read = async (stream: ReadableStream<Uint8Array>): Promise<void> => {
    const decoder = new TextDecoder();
    for await (const bytes of stream) {
      const text = decoder.decode(bytes, { stream: true });
      received += text.length;
      output = (output + text).slice(-outputLimit);
      for (const listener of listeners) listener();
    }
  };
  void read(child.stdout).catch(() => undefined);
  void read(child.stderr).catch(() => undefined);
  const stop = (): void => {
    if (child.exitCode === null && child.signalCode === null) void killProcessTree(child.pid);
  };
  const timer = setTimeout(stop, options.timeoutMs);
  const exited = child.exited.then((code) => {
    clearTimeout(timer);
    return code;
  });
  return {
    output: () => output,
    received: () => received,
    onOutput: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    write: (text) => {
      void Promise.resolve(child.stdin.write(text.replaceAll("\r", "\r\n"))).catch(() => undefined);
      void Promise.resolve(child.stdin.flush()).catch(() => undefined);
    },
    exited,
    stop,
  };
}
