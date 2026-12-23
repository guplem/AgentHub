import { expect, test } from "bun:test";
import { maxMessageFiles, SendMessageBody } from "../../../src/shared/chats.ts";

test("a message takes the photos of a whole class", () => {
  const files = Array.from({ length: maxMessageFiles }, (_, index) => `attachments/${String(index)}.jpg`);
  expect(maxMessageFiles).toBeGreaterThanOrEqual(100);
  expect(SendMessageBody.safeParse({ id: crypto.randomUUID(), text: "", files }).success).toBe(true);
});
