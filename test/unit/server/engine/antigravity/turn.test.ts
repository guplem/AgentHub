import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { TurnLevel } from "../../../../../src/shared/levels.ts";
import type { TurnHistory } from "../../../../../src/shared/engine-port.ts";
import { engineContract } from "../contract.ts";
import { engine, lastText, newFolder, request, run } from "./fixture.ts";

engineContract("antigravity", () => engine(), { plain: "Hello", approval: "approval" });

// What one prompt asks the person, as "kind: line", and the answer that the program got.
async function asks(prompt: string, answer: "allow" | "deny"): Promise<[string[], string]> {
  const asked: string[] = [];
  const events = await run(
    engine(),
    request(prompt, {
      requestApproval: (one) => {
        asked.push(`${one.actionKind}: ${one.summary}`);
        return Promise.resolve(answer);
      },
    }),
  );
  return [asked, lastText(events)];
}

test("text streams in pieces, then comes whole, with the usage at the end", async () => {
  const events = await run(engine(), request("Hello"));
  expect(events.map((event) => event.kind)).toEqual([
    "session_started",
    "text_delta",
    "text_delta",
    "text",
    "turn_finished",
  ]);
  expect(lastText(events)).toBe("You said: Hello");
  expect(events.at(-1)).toMatchObject({ usage: { inputTokens: 10, outputTokens: 3 } });
});

test("a step shows once, from its start to its end", async () => {
  const events = await run(engine(), request("approval"));
  expect(events.map((event) => event.kind)).toEqual([
    "session_started",
    "tool_started",
    "approval_needed",
    "approval_resolved",
    "tool_finished",
    "text_delta",
    "text",
    "turn_finished",
  ]);
  expect(events[1]).toMatchObject({ summary: "Run: cp exam.pdf /elsewhere/exam.pdf" });
});

test("inside the folder nothing asks", async () => {
  for (const prompt of ["command:rm -rf ./old", "write:notes.txt", "write:.agents/skills/a/SKILL.md"])
    expect(await asks(prompt, "deny")).toEqual([[], "allow"]);
});

test("outside it, each action asks with its kind, and a no reaches the program", async () => {
  const expected: [string, string][] = [
    ["command:rm /elsewhere/a", "run-command: Run: rm /elsewhere/a"],
    ["write:/elsewhere/a.txt", "write-outside: Write to /elsewhere/a.txt"],
    ["write:.agents/hooks.json", "write-outside: Write to .agents/hooks.json"],
    ["read:/elsewhere/a.txt", "read-outside: Read /elsewhere/a.txt"],
    ["web:https://example.com", "network: Open https://example.com"],
    ["tool", "other: Add an event"],
  ];
  for (const [prompt, line] of expected) {
    const [asked, answer] = await asks(prompt, "deny");
    expect(asked.map((one) => one.replaceAll("\\", "/"))).toEqual([line]);
    expect(answer).toBe("deny");
  }
});

test("full trust starts the program with no permission questions", async () => {
  const log = join(newFolder(), "log");
  const argsOf = async (fullTrust: boolean): Promise<string> => {
    await run(engine(), request("Hi", { fullTrust, environment: { FAKE_AGY_LOG: log } }));
    const lines = readFileSync(log, "utf8").split("\n");
    return lines.findLast((line) => line.startsWith('{"args"')) ?? "";
  };
  expect(await argsOf(false)).toBe('{"args":["acp"]}');
  expect(await argsOf(true)).toBe('{"args":["acp","--dangerously-skip-permissions"]}');
});

test("a script asks in plain words, and a no with no answer says why the turn ended", async () => {
  const events = await run(engine(), request("workflow", { requestApproval: () => Promise.resolve("deny") }));
  expect(events.find((event) => event.kind === "approval_needed")).toMatchObject({
    actionKind: "run-command",
    summary: "Run a script: Count the marks",
  });
  expect(events.slice(-2).map((event) => event.kind)).toEqual(["notice", "turn_finished"]);
  const allowed = await run(engine(), request("workflow"));
  expect(allowed.some((event) => event.kind === "notice")).toBe(false);
});

test("a turn starts in the mode that asks, whatever the person's settings say", async () => {
  const log = join(newFolder(), "log");
  await run(engine(), request("Hi", { environment: { FAKE_AGY_LOG: log } }));
  expect(readFileSync(log, "utf8")).toContain('"modeId":"default"');
});

test("the words before a question come whole before it, and once", async () => {
  const events = await run(engine(), request("words-question"));
  const texts = events.flatMap((event) => (event.kind === "text" ? [event.text] : []));
  expect(texts).toHaveLength(2);
  expect(texts[0]).toBe("Let me ask you first.");
  expect(texts[1]).not.toContain("Let me ask you first.");
});

test("the answers to questions go back in the form's own values", async () => {
  const answered = async (answers: { selected: number[]; other?: string }[]): Promise<string> =>
    lastText(await run(engine(), request("question", { askQuestions: () => Promise.resolve(answers) })));
  expect(await answered([{ selected: [1] }, { selected: [0, 1] }])).toBe(
    '{"action":"accept","content":{"q1":"2","q2":["1","2"]}}',
  );
  expect(await answered([{ selected: [], other: "Five" }, { selected: [] }])).toBe(
    '{"action":"accept","content":{"q1_other":"Five","q2":[]}}',
  );
  expect(await answered([{ selected: [0] }, { selected: [0, 1], other: "Mine" }])).toBe(
    '{"action":"accept","content":{"q1":"1","q2_other":"Mine","q2":["1","2"]}}',
  );
  const events = await run(engine(), request("question"));
  expect(events.find((event) => event.kind === "approval_needed")).toMatchObject({
    questions: [
      { question: "How long?", multiSelect: false, options: [{ label: "Short" }, { label: "Long" }] },
      { question: "Which?", multiSelect: true, options: [{ label: "A" }, { label: "B" }] },
    ],
  });
  expect(lastText(events)).toBe('{"action":"decline"}');
});

test("a conversation goes on, and a lost one fails before the turn starts", async () => {
  const go = (engineSessionId: string): TurnHistory => ({ kind: "continue", engineSessionId });
  expect((await run(engine(), request("Hi", { history: go("s-1") }))).at(-1)).toMatchObject({
    kind: "turn_finished",
    engineSessionId: "s-1",
  });
  const lost = await run(engine(), request("Hi", { history: go("lost") }));
  expect(lost.map((event) => event.kind)).toEqual(["turn_failed"]);
});

const failures: [string, string, boolean][] = [
  ["error:Error 429, Message: Quota exceeded, Status: RESOURCE_EXHAUSTED", "usage limit", false],
  ["error:Error 401, Message: bad creds, Status: UNAUTHENTICATED", "Log in again", true],
  ["error:Error 503, Status: UNAVAILABLE", "busy", false],
  ["error:something odd", "something odd", false],
  ["stop:max_tokens", "smaller steps", false],
  ["stop:refusal", "refused", false],
  ["crash", "Try again", false],
];
for (const [prompt, words, login] of failures) {
  test(`a failed turn says it in plain words, and never as an answer: ${prompt}`, async () => {
    const events = await run(engine(), request(prompt));
    const last = events.at(-1);
    if (last?.kind !== "turn_failed") throw new Error("the turn did not fail");
    expect(last.reason).toContain(words);
    expect(last.loginExpired === true).toBe(login);
    expect(last.limit?.kind).toBe(words === "usage limit" ? "wait" : undefined);
    expect(events.some((event) => event.kind === "text")).toBe(false);
  });
}

test("no login and no program each say so", async () => {
  expect((await run(engine("logged-out"), request("Hi"))).at(-1)).toMatchObject({ loginExpired: true });
  const missing = (await run(engine("", { locate: () => null }), request("Hi"))).at(-1);
  expect(missing?.kind === "turn_failed" && missing.reason).toContain("not installed");
});

test("a stop cancels the turn in the program", async () => {
  const log = join(newFolder(), "log");
  const controller = new AbortController();
  setTimeout(() => {
    controller.abort();
  }, 700);
  const events = await run(
    engine(),
    request("hang", { environment: { FAKE_AGY_LOG: log }, signal: controller.signal }),
  );
  expect(events.at(-1)).toMatchObject({ kind: "turn_failed", stopped: true });
  while (!readFileSync(log, "utf8").includes("session/cancel")) await Bun.sleep(20);
});

const chosen = async (level: TurnLevel, history: TurnHistory, options = ""): Promise<unknown[]> => {
  const log = join(newFolder(), "log");
  const events = await run(
    engine(options),
    request("Hello", { environment: { FAKE_AGY_LOG: log }, level, history }),
  );
  expect(lastText(events)).toBe("You said: Hello");
  return readFileSync(log, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as { method?: string; params?: Record<string, unknown> })
    .filter((message) => message.method === "session/set_config_option")
    .map((message) => [message.params?.["configId"], message.params?.["value"]]);
};
const fresh: TurnHistory = { kind: "new" };
const old: TurnHistory = { kind: "continue", engineSessionId: "s-old" };

test("each level picks how long the model thinks", async () => {
  expect(await chosen({ level: "normal", changed: false }, fresh)).toEqual([]);
  expect(await chosen({ level: "basic", changed: false }, fresh)).toEqual([["thought_level", "low"]]);
  expect(await chosen({ level: "maximum", changed: false }, fresh)).toEqual([["thought_level", "xhigh"]]);
  // The session kept the low one. A new session tells the usual one.
  expect(await chosen({ level: "normal", changed: true }, old)).toEqual([["thought_level", "high"]]);
  expect(await chosen({ level: "basic", changed: false }, old)).toEqual([]);
});

test("an Antigravity that offers no level, or refuses it, still answers", async () => {
  expect(await chosen({ level: "basic", changed: false }, fresh, "no-options")).toEqual([]);
  expect(await chosen({ level: "basic", changed: false }, fresh, "refuses-options")).toHaveLength(1);
});
