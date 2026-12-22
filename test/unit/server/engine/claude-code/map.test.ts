import { expect, test } from "bun:test";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { limitReason, mapSdkMessages } from "../../../../../src/server/engine/claude-code/map.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import { message } from "./scripted.ts";

async function map(messages: Record<string, unknown>[]): Promise<EngineEvent[]> {
  async function* stream(): AsyncGenerator<SDKMessage> {
    for (const value of messages) yield message(value);
  }
  const events: EngineEvent[] = [];
  for await (const event of mapSdkMessages(stream(), { folder: "/a", platform: "linux" })) {
    events.push(event);
  }
  return events;
}

const init = { type: "system", subtype: "init", session_id: "s1", apiKeySource: "ANTHROPIC_API_KEY" };
const failed = {
  type: "result",
  subtype: "success",
  is_error: true,
  result: "x",
  session_id: "s1",
  usage: {},
};

test("a failed login ends the turn as a login to redo", async () => {
  const events = await map([
    init,
    {
      type: "assistant",
      parent_tool_use_id: null,
      session_id: "s1",
      uuid: "m",
      error: "authentication_failed",
      message: { content: [] },
    },
    failed,
  ]);
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.loginExpired).toBe(true);
});

const resetsAt = Date.UTC(2026, 11, 22, 15, 0) / 1000;
const rejected = (info: Record<string, unknown>): Record<string, unknown> => ({
  type: "rate_limit_event",
  session_id: "s1",
  rate_limit_info: { status: "rejected", ...info },
});
const synthetic = (text: string, error?: string): Record<string, unknown> => ({
  type: "assistant",
  parent_tool_use_id: null,
  session_id: "s1",
  uuid: "m",
  ...(error === undefined ? {} : { error }),
  message: { model: "<synthetic>", content: [{ type: "text", text }] },
});

test("the five-hour and the weekly limit say when the person can go on", () => {
  const five = limitReason({ status: "rejected", rateLimitType: "five_hour", resetsAt }, "UTC");
  expect(five).toBe(
    "Claude reached its usage limit for these five hours. You can go on after Tuesday 22 December, 15:00.",
  );
  const week = limitReason({ status: "rejected", rateLimitType: "seven_day_opus", resetsAt }, "UTC");
  expect(week).toContain("usage limit for this week");
  expect(week).toContain("22 December, 15:00");
});

test("a limit with no time, or a time that is no date, still says what to do", () => {
  expect(limitReason({ status: "rejected" }, "UTC")).toBe("Claude reached its usage limit. Try again later.");
  expect(limitReason({ status: "rejected", resetsAt: 9e15 }, "UTC")).toContain("Try again later.");
});

test("a limit ends the turn once, in our words, not in the program's", async () => {
  const events = await map([
    init,
    rejected({ rateLimitType: "five_hour", resetsAt }),
    synthetic("You've hit your limit · resets 3pm (UTC)", "rate_limit"),
    failed,
  ]);
  expect(events.map((event) => event.kind)).toEqual(["session_started", "turn_failed"]);
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.reason).toContain("usage limit for these five hours");
});

test("a limit that ended before the turn did is no reason for a later failure", async () => {
  const events = await map([
    init,
    rejected({ rateLimitType: "five_hour" }),
    { type: "rate_limit_event", session_id: "s1", rate_limit_info: { status: "allowed" } },
    failed,
  ]);
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.reason).not.toContain("usage limit");
});

test("extra use that goes on after the limit loses no words and is no reason to fail", async () => {
  const events = await map([
    init,
    rejected({ rateLimitType: "five_hour", isUsingOverage: true }),
    synthetic("No response requested."),
    failed,
  ]);
  expect(events.map((event) => event.kind)).toContain("text");
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.reason).not.toContain("usage limit");
});

test("an account with no credit says to add some", async () => {
  const events = await map([init, synthetic("Credit balance is too low", "billing_error"), failed]);
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.reason).toContain("out of credits");
});

test("a program with no login hides its /login line and asks to log in", async () => {
  const events = await map([
    init,
    synthetic("Not logged in · Please run /login", "authentication_failed"),
    failed,
  ]);
  expect(events.map((event) => event.kind)).toEqual(["session_started", "turn_failed"]);
  expect(events.at(-1)).toMatchObject({ loginExpired: true });
});

test("tools and their results become tool events; a subagent's are left out", async () => {
  const events = await map([
    init,
    {
      type: "assistant",
      parent_tool_use_id: null,
      session_id: "s1",
      uuid: "m",
      message: {
        content: [{ type: "tool_use", id: "t1", name: "Read", input: { file_path: "/a/notes.md" } }],
      },
    },
    {
      type: "assistant",
      parent_tool_use_id: "t9",
      session_id: "s1",
      uuid: "m2",
      message: { content: [{ type: "text", text: "inner" }] },
    },
    {
      type: "user",
      parent_tool_use_id: null,
      session_id: "s1",
      message: {
        content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: "six" }] }],
      },
    },
    { type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s1", usage: {} },
  ]);
  expect(events.map((event) => event.kind)).toEqual([
    "session_started",
    "tool_started",
    "tool_finished",
    "turn_finished",
  ]);
  expect(events[1]).toMatchObject({ summary: "Read /a/notes.md" });
});
