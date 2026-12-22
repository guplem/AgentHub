import { expect, test } from "bun:test";
import { limitOf, untilSeconds } from "../../../../src/server/engine/limits.ts";

const now = new Date(2026, 11, 22, 9, 30, 0);
const local = (...parts: [number, number, number, number, number]): string =>
  new Date(...parts).toISOString();
const later = (ms: number): string => new Date(now.getTime() + ms).toISOString();
const minute = 60_000;
const hour = 60 * minute;

const waits: [string, string | undefined][] = [
  ["You've hit your usage limit. Try again at 12:40 PM.", local(2026, 11, 22, 12, 40)],
  // It is past that time today, so it is tomorrow.
  ["You've hit your usage limit. Try again at 8:05 AM.", local(2026, 11, 23, 8, 5)],
  ["You've hit your usage limit. Try again at Dec 25th, 2026 3:05 PM.", local(2026, 11, 25, 15, 5)],
  ["You have hit your ChatGPT usage limit (plus plan). Try again in ~43 min.", later(43 * minute)],
  ["Usage limit reached. Try again in 3 days 4 hours 9 minutes.", later((3 * 24 + 4) * hour + 9 * minute)],
  ["429 RESOURCE_EXHAUSTED: Your quota will reset after 4h22m10s.", later(4 * hour + 22 * minute + 10_000)],
  [
    "429 RESOURCE_EXHAUSTED: You exceeded your current quota, please check your plan and billing details. Please retry in 43.608s.",
    later(43_608),
  ],
  ["Rate limit reached, resets 2026-12-22T18:00:00Z", "2026-12-22T18:00:00.000Z"],
  ["429 Too Many Requests, gave up after 5 tries", undefined],
  ["Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free requests", undefined],
  [
    "You've hit your usage limit. Visit the settings to purchase more credits or try again at 12:40 PM.",
    local(2026, 11, 22, 12, 40),
  ],
  // Nonsense is no time.
  ["Usage limit. Try again in 900 days.", undefined],
];
test.each(waits)("a limit that passes: %p", (words, until) => {
  expect(limitOf(words, now)).toEqual({ kind: "wait", ...(until === undefined ? {} : { until }) });
});

test.each([
  "Your credit balance is too low to access the Anthropic API.",
  "402 Insufficient credits. Add more using https://openrouter.ai/settings/credits",
  "insufficient_quota",
  "429 You exceeded your current quota, please check your plan and billing details.",
  "You do not have enough credits.",
  "403 Key limit exceeded (total limit)",
  "Your workspace is out of credits.",
])("an account with no money left: %p", (words) => {
  expect(limitOf(words, now)).toEqual({ kind: "credit" });
});

test.each([
  "401 Invalid API key",
  "This chat grew too long.",
  "The connection was lost.",
  "413 Request too large for model: tokens per minute, code rate_limit_exceeded",
  "tokens limit exceeded: 140000 > 128000",
  "Maximum tool call limit reached",
  "403 The API requires a quota project, which is not set by default.",
  "",
])("something else: %p", (words) => {
  expect(limitOf(words, now)).toBeNull();
});

test("a time in seconds counts only when it is ahead", () => {
  const at = Math.round(now.getTime() / 1000);
  expect(untilSeconds(at + 60, now)).toEqual({ until: new Date((at + 60) * 1000).toISOString() });
  expect(untilSeconds(at - 60, now)).toEqual({});
  expect(untilSeconds(null, now)).toEqual({});
});
