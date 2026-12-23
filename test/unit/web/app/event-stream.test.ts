import { describe, expect, test } from "bun:test";
import { createEventStream, type StreamSocket } from "../../../../src/web/app/event-stream.ts";
import type { EventEnvelope } from "../../../../src/shared/events.ts";

class FakeSocket implements StreamSocket {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  constructor(readonly url: string) {}
  close(): void {
    this.closed = true;
  }
  receive(envelope: EventEnvelope): void {
    this.onmessage?.({ data: JSON.stringify(envelope) });
  }
}

const setup = (): {
  sockets: FakeSocket[];
  timers: (() => void)[];
  seen: EventEnvelope[];
  states: boolean[];
  stream: ReturnType<typeof createEventStream>;
} => {
  const sockets: FakeSocket[] = [];
  const timers: (() => void)[] = [];
  const seen: EventEnvelope[] = [];
  const states: boolean[] = [];
  const stream = createEventStream({
    url: (query) => `ws://x/api/events${query}`,
    connect: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    setTimer: (run) => {
      timers.push(run);
      return timers.length;
    },
    clearTimer: () => undefined,
  });
  stream.subscribe((envelope) => seen.push(envelope));
  stream.onConnection((connected) => states.push(connected));
  return { sockets, timers, seen, states, stream };
};

const envelope = (seq: number, type = "test.ping"): EventEnvelope => ({ seq, at: "t", type, data: {} });

describe("event stream", () => {
  test("delivers events and reports the connection", () => {
    const { sockets, seen, states } = setup();
    const socket = sockets[0]!;
    expect(socket.url).toBe("ws://x/api/events");
    socket.onopen?.();
    socket.receive({ seq: 0, at: "t", type: "stream.hello", data: { epoch: "e1", seq: 0 } });
    socket.receive(envelope(1));
    expect(seen.map((e) => e.type)).toEqual(["stream.hello", "test.ping"]);
    expect(states).toEqual([true]);
  });

  test("reconnects after a drop and asks for a replay from the last seq", () => {
    const { sockets, timers, states } = setup();
    const first = sockets[0]!;
    first.onopen?.();
    first.receive({ seq: 0, at: "t", type: "stream.hello", data: { epoch: "e1", seq: 0 } });
    first.receive(envelope(4));
    first.onclose?.();
    expect(states).toEqual([true, false]);
    timers[0]?.();
    expect(sockets[1]?.url).toBe("ws://x/api/events?since=4&epoch=e1");
  });

  test("a reset moves the seq forward", () => {
    const { sockets, timers } = setup();
    const first = sockets[0]!;
    first.receive({ seq: 9, at: "t", type: "stream.hello", data: { epoch: "e2", seq: 9 } });
    first.receive({ seq: 9, at: "t", type: "stream.reset", data: { seq: 9 } });
    first.onclose?.();
    timers[0]?.();
    expect(sockets[1]?.url).toBe("ws://x/api/events?since=9&epoch=e2");
  });

  test("ignores bad frames and stops after close", () => {
    const { sockets, timers, seen, stream } = setup();
    const first = sockets[0]!;
    first.onmessage?.({ data: "{nope" });
    expect(seen).toEqual([]);
    stream.close();
    expect(first.closed).toBe(true);
    first.onclose?.();
    expect(timers.length).toBe(0);
  });
});

test("a page that drops before any event asks only for what came after the hello", () => {
  const sockets: {
    url: string;
    onmessage: ((event: { data: unknown }) => void) | null;
    onclose: (() => void) | null;
  }[] = [];
  let retry: (() => void) | null = null;
  createEventStream({
    url: (query) => `ws://hub/api/events${query}`,
    connect: (url) => {
      const socket = { url, onopen: null, onmessage: null, onclose: null, close: () => undefined };
      sockets.push(socket);
      return socket;
    },
    setTimer: (run) => {
      retry = run;
      return 1;
    },
    clearTimer: () => undefined,
  });
  sockets[0]?.onmessage?.({
    data: JSON.stringify({ seq: 50, at: "", type: "stream.hello", data: { epoch: "e1", seq: 50 } }),
  });
  sockets[0]?.onclose?.();
  (retry as (() => void) | null)?.();
  expect(sockets[1]?.url).toBe("ws://hub/api/events?since=50&epoch=e1");
});

test("a wake or an online event tries again at once, but never opens a second socket", () => {
  const { sockets, stream } = setup();
  stream.reconnectNow();
  expect(sockets).toHaveLength(1);
  sockets[0]?.onclose?.();
  stream.reconnectNow();
  expect(sockets).toHaveLength(2);
  stream.close();
  stream.reconnectNow();
  expect(sockets).toHaveLength(2);
});

test("a restart after a long sleep drops a socket that looks open and opens a new one", () => {
  const { sockets, stream, states } = setup();
  sockets[0]?.onopen?.();
  stream.restart();
  expect(sockets[0]?.closed).toBe(true);
  expect(sockets).toHaveLength(2);
  sockets[0]?.onclose?.();
  expect(sockets).toHaveLength(2);
  // The pages hear both, so they read again what they missed.
  sockets[1]?.onopen?.();
  expect(states).toEqual([true, false, true]);
});
