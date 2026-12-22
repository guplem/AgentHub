import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAntigravityEngine,
  type AntigravityDependencies,
} from "../../../../../src/server/engine/antigravity/index.ts";
import { runCommand } from "../../../../../src/server/platform/command.ts";
import { startPipeProcess } from "../../../../../src/server/platform/pipe-process.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../../src/shared/engine-port.ts";

const own = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
);

// The real path: the temporary folder of a Mac is a link, and the program names the real one.
export function newFolder(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), "agenthub-agy-")));
}

export function engine(options = "", overrides: Partial<AntigravityDependencies> = {}): EnginePort {
  return createAntigravityEngine({
    environment: { ...own, FAKE_AGY: options },
    platform: process.platform,
    homeFolder: tmpdir(),
    locate: () => [process.execPath, join(import.meta.dir, "fake-agy.ts")],
    run: runCommand,
    start: startPipeProcess,
    ...overrides,
  });
}

export function request(prompt: string, overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    agentFolder: newFolder(),
    history: { kind: "new" },
    prompt,
    fullTrust: false,
    environment: {},
    requestApproval: () => Promise.resolve("allow"),
    askQuestions: () => Promise.resolve("declined"),
    signal: new AbortController().signal,
    ...overrides,
  };
}

export async function run(port: EnginePort, turn: TurnRequest): Promise<EngineEvent[]> {
  const events: EngineEvent[] = [];
  for await (const event of port.runTurn(turn)) events.push(event);
  return events;
}

export function lastText(events: readonly EngineEvent[]): string {
  const last = events.findLast((event) => event.kind === "text");
  return last?.kind === "text" ? last.text : "";
}
