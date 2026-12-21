import type { LineProcessStarter } from "../../../../../src/server/platform/line-process.ts";

// A stand-in for the PowerShell child: it records each published view, and the test pushes the
// lines that the menu would write.
export interface FakeLineProcess {
  readonly start: LineProcessStarter;
  // The command that started the child.
  readonly command: string[];
  // Each line that the child got.
  readonly published: string[];
  // Writes an output line, as the script does after a menu choice.
  push(line: string): void;
  // Ends the child by itself.
  end(stderr?: string): void;
  closed(): boolean;
}

export function fakeLineProcess(): FakeLineProcess {
  const command: string[] = [];
  const published: string[] = [];
  const queue: string[] = [];
  let wake: () => void = () => undefined;
  let ended = false;
  let closed = false;
  let stderr = "";
  const exited = Promise.withResolvers<number>();
  const lines = async function* (): AsyncIterable<string> {
    for (;;) {
      const line = queue.shift();
      if (line !== undefined) {
        yield line;
        continue;
      }
      if (ended) return;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  };
  const finish = (): void => {
    ended = true;
    wake();
    exited.resolve(0);
  };
  return {
    start: (started) => {
      command.push(...started);
      return {
        publish: (line) => {
          published.push(line);
          return true;
        },
        lines: lines(),
        exited: exited.promise,
        close: () => {
          closed = true;
          finish();
          return Promise.resolve();
        },
        stderrTail: () => stderr,
      };
    },
    command,
    published,
    push: (line) => {
      queue.push(line);
      wake();
    },
    end: (text = "") => {
      stderr = text;
      finish();
    },
    closed: () => closed,
  };
}
