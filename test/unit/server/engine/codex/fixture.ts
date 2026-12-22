import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCodexEngine, type CodexDependencies } from "../../../../../src/server/engine/codex/index.ts";
import { runCommand } from "../../../../../src/server/platform/command.ts";
import { startPipeProcess } from "../../../../../src/server/platform/pipe-process.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../../src/shared/engine-port.ts";

const own = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
);

export const fakeCommand = [process.execPath, join(import.meta.dir, "fake-codex.ts")];

// The real path: the temporary folder of a Mac is a link, and the program names the real one.
export function newFolder(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), "agenthub-codex-")));
}

export function engine(options = "", overrides: Partial<CodexDependencies> = {}): EnginePort {
  return createCodexEngine({
    environment: { ...own, DISPLAY: ":0", FAKE_CODEX: options },
    platform: process.platform,
    homeFolder: tmpdir(),
    locate: () => fakeCommand,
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

// The last message with this method that the fake program got.
export function sent(log: string, method: string): Record<string, unknown> | undefined {
  return readFileSync(log, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as { method?: string; params?: Record<string, unknown> })
    .findLast((message) => message.method === method)?.params;
}
