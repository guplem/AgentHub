import type { HTMLBundle } from "bun";
import type { Env } from "../config.ts";
import type { BuildInfo } from "../platform/build.ts";
import type { System } from "../platform/system.ts";

export interface CliContext {
  readonly argv: readonly string[];
  readonly env: Env;
  readonly build: BuildInfo;
  readonly out: (text: string) => void;
  readonly err: (text: string) => void;
  // The process, the clock and the boot id. A test replaces them.
  readonly system: System;
  readonly webPage?: HTMLBundle;
  readonly webFiles?: Readonly<Record<string, string>>;
}

// One `agenthub <name>` command. Put it in its own file in `commands/`, named after the command,
// and list it in `commands/index.ts`. `run` gets the arguments after the name and returns the exit code.
export interface Command {
  readonly name: string;
  readonly summary: string;
  readonly run: (context: CliContext) => Promise<number>;
}
