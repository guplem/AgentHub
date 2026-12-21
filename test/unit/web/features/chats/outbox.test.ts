import { expect, test } from "bun:test";
import {
  Outbox,
  retryWaitsMs,
  type OutMessage,
  type OutStorage,
} from "../../../../../src/web/features/chats/outbox.ts";

function memory(): OutStorage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const message = (id: string, chatId = "chat", at = 0): OutMessage => ({
  id,
  chatId,
  newChatFor: null,
  text: id,
  files: [],
  skill: null,
  at,
});

class Refused extends Error {}

interface Setup {
  readonly outbox: Outbox;
  readonly sent: string[];
  readonly timers: { run: () => void; ms: number }[];
  readonly net: { fail: Error | null };
  readonly states: () => string[];
  readonly storage: OutStorage;
}

function setup(storage = memory()): Setup {
  const sent: string[] = [];
  const timers: { run: () => void; ms: number }[] = [];
  const net: { fail: Error | null } = { fail: null };
  const outbox = new Outbox({
    send: (each) => {
      if (net.fail !== null) return Promise.reject(net.fail);
      sent.push(each.id);
      return Promise.resolve();
    },
    isRefusal: (error) => error instanceof Refused,
    storage,
    setTimer: (run, ms) => timers.push({ run, ms }),
    clearTimer: () => undefined,
  });
  const states = (): string[] => outbox.list().map((entry) => `${entry.message.id}:${entry.state}`);
  return { outbox, sent, timers, net, states, storage };
}
const settle = (): Promise<void> => Bun.sleep(1);

test("a message goes out, and stays until the chat shows it", async () => {
  const { outbox, sent, states, storage } = setup();
  outbox.add(message("a"));
  expect(states()).toEqual(["a:sending"]);
  await settle();
  expect(sent).toEqual(["a"]);
  expect(states()).toEqual(["a:sent"]);
  expect(storage.length).toBe(0);
  outbox.drop(new Set(["a", "other"]));
  expect(outbox.list()).toEqual([]);
});

test("without the computer, messages wait, keep their order, and go out by themselves", async () => {
  const { outbox, sent, timers, net, states } = setup();
  net.fail = new TypeError("Failed to fetch");
  outbox.add(message("a"));
  outbox.add(message("b"));
  await settle();
  expect(states()).toEqual(["a:waiting", "b:sending"]);
  expect(timers.map((timer) => timer.ms)).toEqual([retryWaitsMs[0] ?? 0]);
  timers[0]?.run();
  await settle();
  expect(timers[1]?.ms).toBe(retryWaitsMs[1] ?? 0);
  net.fail = null;
  outbox.retryNow();
  await settle();
  expect(sent).toEqual(["a", "b"]);
});

test("a refused message waits for the person, and does not hold back the next one", async () => {
  const { outbox, sent, net, states } = setup();
  net.fail = new Refused();
  outbox.add(message("a"));
  await settle();
  net.fail = null;
  outbox.add(message("b"));
  await settle();
  expect(states()).toEqual(["a:refused", "b:sent"]);
  outbox.retry("a");
  await settle();
  expect(sent).toEqual(["b", "a"]);
});

test("a reload keeps the messages that did not go out, in order, and passes over other data", async () => {
  const first = setup();
  first.net.fail = new TypeError("offline");
  first.outbox.add(message("b", "chat", 2));
  first.outbox.add(message("a", "chat", 1));
  await settle();
  first.storage.setItem("agenthub.theme", "dark");
  first.storage.setItem("agenthub.outbox.odd", '{"id":3}');
  const second = setup(first.storage);
  expect(second.states()).toEqual(["a:waiting", "b:waiting"]);
  second.outbox.retryNow();
  await settle();
  expect(second.sent).toEqual(["a", "b"]);
});
