// The seam for a program that Agent Hub talks to line by line, on its input and output. The caller
// closes it; it has no run timeout.
import { CommandMissingError } from "./command.ts";
import { killProcessTree } from "./process-tree.ts";

export interface PipeProcess {
  // Sends one line. A program that is gone ignores it.
  write(line: string): void;
  // Every output line, with no line end and no empty line. Ends when the program closes its output.
  readonly lines: AsyncIterable<string>;
  readonly exited: Promise<number>;
  // Closes the input, which asks the program to stop, and stops it hard after the timeout.
  close(timeoutMs: number): Promise<void>;
  // The last part of the error output, for an error line.
  stderrTail(): string;
}

export interface PipeProcessOptions {
  readonly cwd: string;
  // The whole environment of the program.
  readonly environment: Readonly<Record<string, string>>;
}

export type PipeProcessStarter = (command: readonly string[], options: PipeProcessOptions) => PipeProcess;

const stderrLimit = 4_000;

export const startPipeProcess: PipeProcessStarter = (command, options) => {
  const child = spawn(command, options);
  let stderr = "";
  void (async () => {
    const decoder = new TextDecoder();
    for await (const bytes of child.stderr)
      stderr = (stderr + decoder.decode(bytes, { stream: true })).slice(-stderrLimit);
  })().catch(() => undefined);
  let closing: Promise<void> | null = null;
  const close = async (timeoutMs: number): Promise<void> => {
    // Not awaited: a stuck program never reads the end of its input.
    void Promise.resolve()
      .then(() => child.stdin.end())
      .catch(() => undefined);
    const exited = await Promise.race([
      child.exited.then(() => true),
      Bun.sleep(timeoutMs).then(() => false),
    ]);
    if (!exited) await killProcessTree(child.pid);
  };
  return {
    write: (line) => {
      try {
        void Promise.resolve(child.stdin.write(`${line}\n`)).catch(() => undefined);
        void Promise.resolve(child.stdin.flush()).catch(() => undefined);
      } catch {
        // The program is gone: its output ends, and the reader sees that.
      }
    },
    lines: readLines(child.stdout),
    exited: child.exited,
    close: (timeoutMs) => (closing ??= close(timeoutMs)),
    stderrTail: () => stderr.trim(),
  };
};

function spawn(
  command: readonly string[],
  options: PipeProcessOptions,
): Bun.Subprocess<"pipe", "pipe", "pipe"> {
  try {
    return Bun.spawn([...command], {
      cwd: options.cwd,
      env: { ...options.environment },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
      // Its own process group, so a hard stop reaches the programs that it started too.
      detached: process.platform !== "win32",
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EACCES") throw new CommandMissingError(command[0] ?? "");
    throw error;
  }
}

// Splits on LF only: a JSON line may hold U+2028, which a generic line reader takes as a line end.
async function* readLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.replace(/\r$/, "");
      if (line.trim() !== "") yield line;
    }
  }
  const last = buffer.replace(/\r$/, "");
  if (last.trim() !== "") yield last;
}
