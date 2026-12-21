// The `pi --mode rpc` child: JSON records, one per line, on its input and output. Tests replace the
// starter with a fake that replays records. Adapted from Eva (guplem/eva, MIT).
import { killProcessTree } from "../../platform/process-tree.ts";

export type PiRecord = Readonly<Record<string, unknown>>;

export interface PiProcess {
  send(record: PiRecord): void;
  // Every output record, in order. Ends when pi exits.
  readonly records: AsyncIterable<PiRecord>;
  // Closes the input, which asks pi to stop, and stops it hard after the timeout.
  close(timeoutMs: number): Promise<void>;
  // The last part of the error output, for an error line.
  stderrTail(): string;
}

export interface PiProcessOptions {
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
}

export type PiStarter = (command: readonly string[], options: PiProcessOptions) => PiProcess;

const stderrLimit = 4_000;

export const startPi: PiStarter = (command, options) => {
  const child = Bun.spawn([...command], {
    cwd: options.cwd,
    env: { ...options.environment },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
    // Its own process group, so a stop reaches pi's shell children too.
    detached: process.platform !== "win32",
  });
  let stderr = "";
  void (async () => {
    const decoder = new TextDecoder();
    for await (const bytes of child.stderr)
      stderr = (stderr + decoder.decode(bytes, { stream: true })).slice(-stderrLimit);
  })().catch(() => undefined);
  return {
    send: (record) => {
      void Promise.resolve(child.stdin.write(`${JSON.stringify(record)}\n`)).catch(() => undefined);
      void Promise.resolve(child.stdin.flush()).catch(() => undefined);
    },
    records: readJsonLines(child.stdout),
    close: async (timeoutMs) => {
      // Not awaited: a stuck pi never reads the end of its input.
      void Promise.resolve()
        .then(() => child.stdin.end())
        .catch(() => undefined);
      const exited = await Promise.race([
        child.exited.then(() => true),
        Bun.sleep(timeoutMs).then(() => false),
      ]);
      if (!exited) await killProcessTree(child.pid);
    },
    stderrTail: () => stderr,
  };
};

// Splits a byte stream into JSON records on LF only, with no line length limit: one record can be
// large, and a JSON string may hold U+2028, which a generic line reader takes as a line end.
export async function* readJsonLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<PiRecord> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const record = parseRecord(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      if (record !== null) yield record;
      newline = buffer.indexOf("\n");
    }
  }
  const last = parseRecord(buffer);
  if (last !== null) yield last;
}

function parseRecord(line: string): PiRecord | null {
  const trimmed = line.endsWith("\r") ? line.slice(0, -1) : line;
  if (trimmed.trim() === "") return null;
  try {
    const value: unknown = JSON.parse(trimmed);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as PiRecord) : null;
  } catch {
    return null;
  }
}
