// Runs a program and waits for it, on Windows and Linux. No shell: the arguments go to the
// program as they are. A program that does not exist gives `CommandMissingError`.

export interface CommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface CommandOptions {
  readonly timeoutMs: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type RunCommand = (argv: readonly string[], options: CommandOptions) => Promise<CommandResult>;

export class CommandMissingError extends Error {
  constructor(readonly program: string) {
    super(`The program ${program} was not found.`);
  }
}

// Reads the output to its end, or until `cut`: a program that this one started can keep it open for long.
function reading(stream: ReadableStream<Uint8Array>): {
  readonly text: Promise<string>;
  readonly cut: () => void;
} {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const all = async (): Promise<string> => {
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      text += decoder.decode(value, { stream: true });
    }
  };
  return {
    text: all(),
    cut: () => {
      void reader.cancel().catch(() => undefined);
    },
  };
}

// The way to stop each command that runs.
const running = new Set<() => void>();
let ending = false;

/** Ends every command that runs, and each later one at once, as its time limit does. For the end of the process. */
export function endCommands(): void {
  ending = true;
  for (const stop of running) stop();
}

export const runCommand: RunCommand = async (argv, options) => {
  const [program, ...args] = argv;
  if (program === undefined) throw new CommandMissingError("");
  let child: Bun.Subprocess<"ignore", "pipe", "pipe">;
  try {
    child = Bun.spawn([program, ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
      ...(options.env === undefined ? {} : { env: { ...options.env } }),
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EACCES") throw new CommandMissingError(program);
    throw error;
  }
  const output = reading(child.stdout);
  const errors = reading(child.stderr);
  const stop = (): void => {
    child.kill();
    output.cut();
    errors.cut();
  };
  running.add(stop);
  if (ending) stop();
  const timer = setTimeout(stop, options.timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([output.text, errors.text, child.exited]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
    running.delete(stop);
  }
};
