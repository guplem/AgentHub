// Runs `agenthub <argv>` in this process, with English texts and a real system unless a test
// replaces parts of it.
import { runCli } from "../../../../src/server/cli/index.ts";
import { realSystem, type System } from "../../../../src/server/platform/system.ts";

export interface CliRun {
  readonly code: Promise<number>;
  readonly out: () => string;
  readonly err: () => string;
}

export function startCli(
  argv: string[],
  env: Record<string, string> = {},
  system: Partial<System> = {},
): CliRun {
  let out = "";
  let err = "";
  const code = runCli({
    argv,
    env: { AGENTHUB_LANG: "en", ...env },
    build: { version: "1.2.3", sha: "abc" },
    system: { ...realSystem(), ...system },
    out: (text) => {
      out += text;
    },
    err: (text) => {
      err += text;
    },
  });
  return { code, out: () => out, err: () => err };
}

export async function cli(
  argv: string[],
  env: Record<string, string> = {},
  system: Partial<System> = {},
): Promise<{ code: number; out: string; err: string }> {
  const run = startCli(argv, env, system);
  const code = await run.code;
  return { code, out: run.out(), err: run.err() };
}

// Waits until the output says the server runs, and returns its address.
export async function runningUrl(run: CliRun): Promise<string> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const match = /running at (http:\/\/\S+)/.exec(run.out());
    if (match?.[1] !== undefined) return match[1];
    await Bun.sleep(25);
  }
  throw new Error(`the server did not start: ${run.err()}`);
}
