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

export class TerminalStartError extends Error {}

export const startTerminal: TerminalStarter = (command, options) => {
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
    throw new TerminalStartError(`Could not start ${command[0] ?? "the program"}.`, { cause: error });
  }
  if (child.terminal === undefined) {
    // This system gives no terminal: the program would wait in silence until the timeout.
    child.kill();
    throw new TerminalStartError("This system gives Agent Hub no terminal for the program.");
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
      child.terminal?.write(text);
    },
    exited,
    stop,
  };
};
