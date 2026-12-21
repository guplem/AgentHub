import { expect, test } from "bun:test";
import { z } from "zod";
import { defineEvent } from "../../../../src/shared/events.ts";
import { createEventBus } from "../../../../src/server/http/bus.ts";

const ping = defineEvent("test.ping", z.object({ n: z.number() }));

test("each event gets the next sequence number and reaches every listener", () => {
  const bus = createEventBus({ epoch: "e1" });
  const seen: number[] = [];
  bus.subscribe((envelope) => seen.push(envelope.seq));
  bus.publish(ping, { n: 1 });
  bus.publish(ping, { n: 2 });
  expect(seen).toEqual([1, 2]);
  expect(bus.seq()).toBe(2);
});

test("a page that comes back gets the events it missed", () => {
  const bus = createEventBus({ epoch: "e1" });
  bus.publish(ping, { n: 1 });
  bus.publish(ping, { n: 2 });
  expect(bus.replay({ epoch: "e1", since: 1 })?.map((envelope) => envelope.data)).toEqual([{ n: 2 }]);
});

test("a page from an earlier server run, or too far behind, must reset", () => {
  const bus = createEventBus({ epoch: "e1", capacity: 2 });
  for (let n = 1; n <= 5; n += 1) bus.publish(ping, { n });
  expect(bus.replay({ epoch: "other", since: 4 })).toBeNull();
  expect(bus.replay({ epoch: "e1", since: 1 })).toBeNull();
  expect(bus.replay({ epoch: "e1", since: 3 })?.length).toBe(2);
});
