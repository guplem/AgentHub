import { expect, test } from "bun:test";
import { createChannel } from "../../../../src/server/engine/channel.ts";

test("values come out in the order they went in, and the reader ends after close", async () => {
  const channel = createChannel<number>();
  channel.push(1);
  setTimeout(() => {
    channel.push(2);
    channel.close();
    channel.push(3);
  }, 1);
  const seen: number[] = [];
  for await (const value of channel.values) seen.push(value);
  expect(seen).toEqual([1, 2]);
});
