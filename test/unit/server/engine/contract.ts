// The contract every engine adapter must pass. Call `engineContract` from the adapter's own test
// file with a way to create it and a prompt for each case. The fake engine runs it in fake.test.ts.
import { expect, test } from "bun:test";
import { isTurnEnd, type EngineEvent } from "../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../src/shared/engine-port.ts";

export interface ContractPrompts {
  readonly plain: string;
  readonly approval: string;
}

export function engineContract(label: string, create: () => EnginePort, prompts: ContractPrompts): void {
  const request = (
    prompt: string,
    signal: AbortSignal,
    overrides: Partial<TurnRequest> = {},
  ): TurnRequest => ({
    agentFolder: ".",
    history: { kind: "new" },
    prompt,
    fullTrust: false,
    environment: {},
    requestApproval: () => Promise.resolve("allow"),
    askQuestions: () => Promise.resolve("declined"),
    signal,
    ...overrides,
  });
  const run = async (turn: TurnRequest): Promise<EngineEvent[]> => {
    const events: EngineEvent[] = [];
    for await (const event of create().runTurn(turn)) events.push(event);
    return events;
  };

  test(`${label}: a turn ends with exactly one end event, as its last event`, async () => {
    const events = await run(request(prompts.plain, new AbortController().signal));
    expect(events.filter(isTurnEnd)).toHaveLength(1);
    expect(isTurnEnd(events.at(-1) ?? { kind: "notice", text: "" })).toBe(true);
  });

  test(`${label}: a finished turn names its session, and continuing keeps it`, async () => {
    const first = (await run(request(prompts.plain, new AbortController().signal))).at(-1);
    if (first?.kind !== "turn_finished") throw new Error("the first turn did not finish");
    const again = await run(
      request(prompts.plain, new AbortController().signal, {
        history: { kind: "continue", engineSessionId: first.engineSessionId },
      }),
    );
    const last = again.at(-1);
    expect(last?.kind === "turn_finished" && last.engineSessionId).toBe(first.engineSessionId);
  });

  test(`${label}: an approval is shown before the engine waits, then resolved`, async () => {
    const seen: string[] = [];
    const events = await run(
      request(prompts.approval, new AbortController().signal, {
        requestApproval: () => {
          seen.push("asked");
          return Promise.resolve("deny");
        },
      }),
    );
    const needed = events.findIndex((event) => event.kind === "approval_needed");
    const resolved = events.findIndex((event) => event.kind === "approval_resolved");
    expect(seen).toEqual(["asked"]);
    expect(needed).toBeGreaterThanOrEqual(0);
    expect(resolved).toBeGreaterThan(needed);
  });

  test(`${label}: a stop while it waits for the person ends the turn as stopped`, async () => {
    const controller = new AbortController();
    const events = await run(
      request(prompts.approval, controller.signal, {
        requestApproval: () => {
          controller.abort();
          return new Promise(() => undefined);
        },
      }),
    );
    const last = events.at(-1);
    expect(last?.kind === "turn_failed" && last.stopped).toBe(true);
  });

  test(`${label}: a stopped turn still names its conversation`, async () => {
    const controller = new AbortController();
    const events = await run(
      request(prompts.approval, controller.signal, {
        requestApproval: () => {
          controller.abort();
          return new Promise(() => undefined);
        },
      }),
    );
    const started = events.find((event) => event.kind === "session_started");
    const last = events.at(-1);
    expect(started).toBeDefined();
    expect(last?.kind === "turn_failed" && last.engineSessionId).toBe(
      started?.kind === "session_started" ? started.engineSessionId : "none",
    );
  });
}
