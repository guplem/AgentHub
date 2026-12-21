import { expect, test } from "bun:test";
import type { EngineEvent } from "../../../../src/shared/engine-events.ts";
import type { TurnRequest } from "../../../../src/shared/engine-port.ts";
import { createFakeEngine } from "../../../../src/server/engine/fake.ts";
import { engineContract } from "./contract.ts";

engineContract("the fake engine", () => createFakeEngine(), { plain: "Hello", approval: "needs approval" });

function request(prompt: string, overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    agentFolder: "/agents/class-helper",
    history: { kind: "new" },
    prompt,
    fullTrust: false,
    environment: {},
    requestApproval: () => Promise.resolve("allow"),
    askQuestions: () => Promise.resolve([{ selected: [1] }]),
    signal: new AbortController().signal,
    ...overrides,
  };
}

async function run(prompt: string, overrides: Partial<TurnRequest> = {}): Promise<EngineEvent[]> {
  const events: EngineEvent[] = [];
  for await (const event of createFakeEngine().runTurn(request(prompt, overrides))) events.push(event);
  return events;
}

const kinds = (events: EngineEvent[]): string[] => events.map((event) => event.kind);

test("a plain turn streams text pieces, then the text, then finishes", async () => {
  const events = await run("Hello");
  expect(kinds(events).slice(0, 2)).toEqual(["session_started", "text_delta"]);
  expect(kinds(events).slice(-2)).toEqual(["text", "turn_finished"]);
  const deltas = events.flatMap((event) => (event.kind === "text_delta" ? [event.text] : []));
  const text = events.find((event) => event.kind === "text");
  expect(text?.kind === "text" && text.text).toBe(deltas.join(""));
});

test("a tool turn starts and finishes one tool step", async () => {
  expect(kinds(await run("please use a tool"))).toContain("tool_started");
  expect(kinds(await run("please use a tool"))).toContain("tool_finished");
});

test("an approval turn asks, waits and reports the answer", async () => {
  const asked: string[] = [];
  const events = await run("needs approval", {
    requestApproval: (approval) => {
      asked.push(approval.actionKind);
      return Promise.resolve("deny");
    },
  });
  expect(asked).toEqual(["write-outside"]);
  const resolved = events.find((event) => event.kind === "approval_resolved");
  expect(resolved?.kind === "approval_resolved" && resolved.answer).toBe("deny");
  expect(kinds(events).at(-1)).toBe("turn_finished");
});

test("a question turn shows the questions and carries the answers", async () => {
  const events = await run("ask me a question");
  const needed = events.find((event) => event.kind === "approval_needed");
  expect(needed?.kind === "approval_needed" && needed.questions?.length).toBe(1);
  const resolved = events.find((event) => event.kind === "approval_resolved");
  expect(resolved?.kind === "approval_resolved" && resolved.answers).toEqual([{ selected: [1] }]);
});

test("a failing turn ends with one failure", async () => {
  const events = await run("make it fail");
  expect(kinds(events).at(-1)).toBe("turn_failed");
  expect(
    events.filter((event) => event.kind === "turn_failed" || event.kind === "turn_finished"),
  ).toHaveLength(1);
});

test("a stopped turn fails", async () => {
  const controller = new AbortController();
  controller.abort();
  expect(kinds(await run("Hello", { signal: controller.signal })).at(-1)).toBe("turn_failed");
});

test("the fake engine starts ready", async () => {
  expect(await createFakeEngine().setup.detect()).toEqual({
    installed: true,
    loggedIn: true,
    version: "1.0.0-fake",
  });
});

test("the other scripts: a failed tool step, a notice, an expired login", async () => {
  const events = await run("error and notice");
  expect(events.some((event) => event.kind === "tool_finished" && event.isError)).toBe(true);
  expect(kinds(events)).toContain("notice");
  const login = (await run("login")).at(-1);
  expect(login?.kind === "turn_failed" && login.loginExpired).toBe(true);
});

test("an unanswered question is denied as timed out", async () => {
  const events = await run("question", { askQuestions: () => Promise.resolve("expired") });
  const resolved = events.find((event) => event.kind === "approval_resolved");
  expect(resolved?.kind === "approval_resolved" && resolved.timedOut).toBe(true);
});
