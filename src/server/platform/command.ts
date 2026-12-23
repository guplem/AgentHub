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

const running = new Set<Bun.Subprocess>();
let ending = false;

/** Ends every command that runs, and each later one at once, as its time limit does. For the end of the process. */
export function endCommands(): void {
  ending = true;
  for (const child of running) child.kill();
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
  running.add(child);
  if (ending) child.kill();
  const timer = setTimeout(() => {
    child.kill();
  }, options.timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
    running.delete(child);
  }
};
