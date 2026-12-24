import { expect, test } from "bun:test";
import { turnLevel, type Level } from "../../../src/shared/levels.ts";

const turn = (state: string, level?: Level): { state: string; messages: { level?: Level }[] } => ({
  state,
  messages: [level === undefined ? {} : { level }],
});

test("a level changed when the last good turn, or one after it, had another", () => {
  const normal = [{}];
  expect(turnLevel(normal, [])).toEqual({ level: "normal", changed: false });
  expect(turnLevel(normal, [turn("done", "basic")]).changed).toBe(true);
  expect(turnLevel(normal, [turn("done", "basic"), turn("done")]).changed).toBe(false);
  // The person stopped it, perhaps before the AI heard of the new level.
  expect(turnLevel(normal, [turn("done", "basic"), turn("stopped")]).changed).toBe(true);
  expect(turnLevel(normal, [turn("failed", "basic"), turn("failed")]).changed).toBe(true);
});
