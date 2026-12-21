import { expect, test } from "bun:test";
import type { EngineEvent, TurnEvent } from "../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../src/shared/engine-port.ts";
import { createFakeSetup } from "../../../../src/server/engine/fake-setup.ts";
import { runGuardedTurn } from "../../../../src/server/engine/turn.ts";

function engine(run: () => AsyncIterable<EngineEvent>): EnginePort {
  return {
    name: "pi",
    runTurn: run,
    setup: createFakeSetup("pi", { delayMs: 0 }),
  };
}

const request = { signal: new AbortController().signal, history: { kind: "new" } } as TurnRequest;
const finished: EngineEvent = { kind: "turn_finished", engineSessionId: "s1", usage: null };

async function collect(port: EnginePort): Promise<TurnEvent[]> {
  const events: TurnEvent[] = [];
  const options = { turnId: "t1", now: () => new Date("2026-01-01T00:00:00Z") };
  for await (const event of runGuardedTurn(port, request, options)) events.push(event);
  return events;
}

test("each event gets the turn, the next sequence number and the time", async () => {
  const events = await collect(
    engine(async function* () {
      yield { kind: "text_delta", text: "Hi" };
      yield finished;
    }),
  );
  expect(events.map((event) => [event.turnId, event.seq, event.at])).toEqual([
    ["t1", 1, "2026-01-01T00:00:00.000Z"],
    ["t1", 2, "2026-01-01T00:00:00.000Z"],
  ]);
});

test("events after the end are dropped", async () => {
  const events = await collect(
    engine(async function* () {
      yield finished;
      yield { kind: "text_delta", text: "late" };
      yield finished;
    }),
  );
  expect(events.map((event) => event.kind)).toEqual(["turn_finished"]);
});

test("a stream with no end gets a failure at the end", async () => {
  const events = await collect(
    engine(async function* () {
      yield { kind: "text_delta", text: "Hi" };
    }),
  );
  expect(events.map((event) => event.kind)).toEqual(["text_delta", "turn_failed"]);
});

test("an engine that throws ends the turn with its reason", async () => {
  const events = await collect(
    engine(async function* () {
      yield { kind: "text_delta", text: "Hi" };
      throw new Error("the program closed");
    }),
  );
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.reason).toBe("the program closed");
});

test("an error after the end adds no second end event", async () => {
  const events = await collect(
    engine(async function* () {
      try {
        yield finished;
      } finally {
        // eslint-disable-next-line no-unsafe-finally
        throw new Error("cleanup failed");
      }
    }),
  );
  expect(events.map((event) => event.kind)).toEqual(["turn_finished"]);
});

test("a stop ends the turn at once, even when the engine ignores it", async () => {
  const controller = new AbortController();
  const port = engine(async function* () {
    yield { kind: "text_delta", text: "Hi" };
    await new Promise(() => undefined);
  });
  const events: TurnEvent[] = [];
  for await (const event of runGuardedTurn(
    port,
    { signal: controller.signal, history: { kind: "new" } } as TurnRequest,
    {
      turnId: "t1",
    },
  )) {
    events.push(event);
    controller.abort();
  }
  const last = events.at(-1);
  expect(events.map((event) => event.kind)).toEqual(["text_delta", "turn_failed"]);
  expect(last?.kind === "turn_failed" && last.stopped).toBe(true);
});

test("a stop ended by the guard keeps the conversation the engine named", async () => {
  const controller = new AbortController();
  const port = engine(async function* () {
    yield { kind: "session_started", engineSessionId: "s9" };
    await new Promise(() => undefined);
  });
  const events: TurnEvent[] = [];
  for await (const event of runGuardedTurn(
    port,
    { signal: controller.signal, history: { kind: "new" } } as TurnRequest,
    {
      turnId: "t1",
    },
  )) {
    events.push(event);
    controller.abort();
  }
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.engineSessionId).toBe("s9");
});

test("an engine that throws because of a stop shows a stop", async () => {
  const controller = new AbortController();
  const port = engine(async function* () {
    controller.abort();
    if (controller.signal.aborted) throw new Error("AbortError");
    yield { kind: "text_delta", text: "never" };
  });
  const events: TurnEvent[] = [];
  for await (const event of runGuardedTurn(
    port,
    { signal: controller.signal, history: { kind: "new" } } as TurnRequest,
    {
      turnId: "t1",
    },
  )) {
    events.push(event);
  }
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.stopped).toBe(true);
});
