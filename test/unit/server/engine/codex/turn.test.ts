import { expect, test } from "bun:test";
import { failureOf, resetOf } from "../../../../../src/server/engine/codex/map.ts";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chooseModel } from "../../../../../src/server/engine/codex/level.ts";
import type { TurnLevel } from "../../../../../src/shared/levels.ts";
import type { ApprovalRequest } from "../../../../../src/shared/engine-port.ts";
import { engineContract } from "../contract.ts";
import { engine, newFolder, request, run, sent } from "./fixture.ts";

engineContract("codex", () => engine(), { plain: "Hello", approval: "approval" });

function asking(answer: "allow" | "deny" = "allow"): {
  asked: ApprovalRequest[];
  requestApproval: (one: ApprovalRequest) => Promise<"allow" | "deny">;
} {
  const asked: ApprovalRequest[] = [];
  return {
    asked,
    requestApproval: (one) => {
      asked.push(one);
      return Promise.resolve(answer);
    },
  };
}

test("text streams, then comes whole, with the usage at the end", async () => {
  const events = await run(engine(), request("Hello"));
  expect(events.map((event) => event.kind)).toEqual([
    "session_started",
    "text_delta",
    "text",
    "turn_finished",
  ]);
  expect(events[2]).toMatchObject({ text: "You said: Hello" });
  expect(events.at(-1)).toMatchObject({ usage: { inputTokens: 10, outputTokens: 3 } });
});

test("a new thread works in the agent's folder, inside its sandbox", async () => {
  const folder = newFolder();
  const log = join(folder, "log");
  await run(engine(), request("Hello", { agentFolder: folder, environment: { FAKE_CODEX_LOG: log } }));
  expect(sent(log, "thread/start")).toMatchObject({
    cwd: folder,
    sandbox: "workspace-write",
    approvalPolicy: "on-request",
  });
  expect(sent(log, "skills/extraRoots/set")).toBeUndefined();
});

test("full trust has no sandbox and asks nothing", async () => {
  const folder = newFolder();
  const log = join(folder, "log");
  const { asked, requestApproval } = asking();
  await run(
    engine(),
    request("approval", {
      agentFolder: folder,
      environment: { FAKE_CODEX_LOG: log },
      fullTrust: true,
      requestApproval,
    }),
  );
  expect(sent(log, "thread/start")).toMatchObject({
    sandbox: "danger-full-access",
    approvalPolicy: "on-request",
  });
  expect(asked).toEqual([]);
});

test("Codex reads the agent's own skills when it has no pointers", async () => {
  const folder = newFolder();
  const log = join(folder, "log");
  mkdirSync(join(folder, "skills"));
  await run(engine(), request("Hello", { agentFolder: folder, environment: { FAKE_CODEX_LOG: log } }));
  expect(sent(log, "skills/extraRoots/set")).toEqual({ extraRoots: [join(folder, "skills")] });
});

test("on Windows with no sandbox, it asks for the one that needs no administrator", async () => {
  const folder = newFolder();
  const log = join(folder, "log");
  await run(
    engine("", { platform: "win32" }),
    request("Hello", { agentFolder: folder, environment: { FAKE_CODEX_LOG: log } }),
  );
  expect(sent(log, "thread/start")).toMatchObject({ config: { "windows.sandbox": "unelevated" } });
});

test("a command that leaves the folder asks, and a no reaches Codex", async () => {
  const { asked, requestApproval } = asking("deny");
  const events = await run(engine(), request("approval", { requestApproval }));
  expect(asked).toEqual([
    {
      requestId: "codex-1",
      toolName: "command",
      actionKind: "run-command",
      summary: "Run: cp exam.pdf /elsewhere/exam.pdf",
    },
  ]);
  expect(events.findLast((event) => event.kind === "tool_finished")).toMatchObject({
    kind: "tool_finished",
    isError: true,
  });
  expect(events.findLast((event) => event.kind === "text")).toMatchObject({ kind: "text", text: "decline" });
});

test("a risky command that stays in the folder runs without a question", async () => {
  const { asked, requestApproval } = asking("deny");
  const events = await run(engine(), request("command:rm -rf ./old", { requestApproval }));
  expect(asked).toEqual([]);
  expect(events.findLast((event) => event.kind === "text")).toMatchObject({ kind: "text", text: "accept" });
});

test("a command that names no path still asks: it may want to leave the sandbox", async () => {
  for (const command of ["cd; touch escaped.txt", "npm install -g tool", "rm -rf ./a && git push"]) {
    const { asked, requestApproval } = asking("deny");
    await run(engine(), request(`escalated:${command}`, { requestApproval }));
    expect(asked.map((one) => one.summary)).toEqual([`Run: ${command}`]);
  }
});

test("a file inside is free, but not when the sandbox refused it", async () => {
  const inside = asking();
  await run(engine(), request("file:notes.txt", inside));
  expect(inside.asked).toEqual([]);
  const retry = asking("deny");
  await run(engine(), request("retry:link/notes.txt", retry));
  expect(retry.asked.map((one) => one.actionKind)).toEqual(["write-outside"]);
});

test("a permission for files and the network asks for each, and gives only what was allowed", async () => {
  const kinds: string[] = [];
  const events = await run(
    engine(),
    request("permissions:all", {
      requestApproval: (one) => {
        kinds.push(`${one.actionKind}: ${one.summary}`);
        return Promise.resolve(one.actionKind === "network" ? "allow" : "deny");
      },
    }),
  );
  expect(kinds).toEqual(["write-outside: Write to /elsewhere", "network: Use the internet"]);
  expect(events.findLast((event) => event.kind === "text")).toMatchObject({
    text: JSON.stringify({ permissions: { network: { enabled: true } }, scope: "turn" }),
  });
});

test("the network, a file, a permission and a tool each ask with their kind", async () => {
  const kinds: string[] = [];
  for (const prompt of ["network", "file:/elsewhere/a.txt", "permissions", "tool"]) {
    const { asked, requestApproval } = asking();
    await run(engine(), request(prompt, { requestApproval }));
    kinds.push(...asked.map((one) => `${one.actionKind}: ${one.summary}`));
  }
  expect(kinds).toEqual([
    "network: Open example.com",
    "write-outside: Write to /elsewhere/a.txt",
    "read-outside: Read /elsewhere",
    "other: Allow calendar to add an event?",
  ]);
});

test("a permission is given for this turn only, and only what was asked", async () => {
  const events = await run(engine(), request("permissions"));
  expect(events.findLast((event) => event.kind === "text")).toMatchObject({
    text: JSON.stringify({
      permissions: { fileSystem: { read: ["/elsewhere"], write: null } },
      scope: "turn",
    }),
  });
});

test("a question waits for the person, and the answer goes back by its id", async () => {
  const events = await run(
    engine(),
    request("question", { askQuestions: () => Promise.resolve([{ selected: [1] }]) }),
  );
  expect(events.findLast((event) => event.kind === "approval_resolved")).toMatchObject({
    kind: "approval_resolved",
    answer: "allow",
  });
  expect(events.findLast((event) => event.kind === "text")).toMatchObject({
    text: '{"answers":{"len":{"answers":["Long"]}}}',
  });
});

test("the answer to a question that does not wait joins the turn", async () => {
  const events = await run(
    engine(),
    request("async-question:steer", { askQuestions: () => Promise.resolve([{ selected: [0] }]) }),
  );
  expect(events.filter((event) => event.kind === "text").map((event) => event.text)).toEqual([
    "Got How long?\nShort",
  ]);
  expect(events.filter((event) => event.kind === "turn_finished")).toHaveLength(1);
});

test("the answer after the model stopped starts its next turn", async () => {
  const events = await run(
    engine(),
    request("async-question", {
      askQuestions: async () => {
        await Bun.sleep(100);
        return [{ selected: [], other: "Five pages" }];
      },
    }),
  );
  expect(events.at(-2)).toMatchObject({ kind: "text", text: "You said: How long?\nFive pages" });
  expect(events.at(-1)?.kind).toBe("turn_finished");
});

test("the steps of a helper agent stay out of the chat, and its end does not end the turn", async () => {
  const events = await run(engine(), request("helper"));
  expect(events.filter((event) => event.kind === "text_delta").map((event) => event.text)).toEqual(["Mine"]);
});

test("a conversation goes on, and a lost one fails before the turn starts", async () => {
  const kept = await run(engine(), request("Hi", { history: { kind: "continue", engineSessionId: "t-1" } }));
  // The usage of the older turn, which Codex tells again, does not count.
  expect(kept.at(-1)).toMatchObject({
    kind: "turn_finished",
    engineSessionId: "t-1",
    usage: { inputTokens: 10, outputTokens: 3 },
  });
  const lost = await run(engine(), request("Hi", { history: { kind: "continue", engineSessionId: "lost" } }));
  expect(lost.map((event) => event.kind)).toEqual(["turn_failed"]);
});

const errors: [string, string, boolean][] = [
  ['{"message":"Try again at 12:40 AM.","codexErrorInfo":"usageLimitExceeded"}', "usage limit", false],
  [
    '{"message":"401","codexErrorInfo":{"httpConnectionFailed":{"httpStatusCode":401}}}',
    "Log in again",
    true,
  ],
  ['{"message":"no","codexErrorInfo":"unauthorized"}', "Log in again", true],
  ['{"message":"no","codexErrorInfo":{"httpConnectionFailed":{"httpStatusCode":403}}}', "paid plan", false],
  [
    '{"message":"no","codexErrorInfo":{"responseStreamDisconnected":{"httpStatusCode":null}}}',
    "internet",
    false,
  ],
  ['{"message":"odd","codexErrorInfo":"other"}', "(odd)", false],
];
for (const [error, words, login] of errors) {
  test(`a failed turn says it in plain words: ${words}`, async () => {
    const last = (await run(engine(), request(`error:${error}`))).at(-1);
    if (last?.kind !== "turn_failed") throw new Error("the turn did not fail");
    expect(last.reason).toContain(words);
    expect(last.loginExpired === true).toBe(login);
  });
}

test("no login, no program and a crash each say so", async () => {
  expect((await run(engine("logged-out"), request("Hi"))).at(-1)).toMatchObject({ loginExpired: true });
  const missing = (await run(engine("", { locate: () => null }), request("Hi"))).at(-1);
  expect(missing?.kind === "turn_failed" && missing.reason).toContain("not installed");
  const crash = (await run(engine(), request("crash"))).at(-1);
  expect(crash?.kind === "turn_failed" && crash.reason).toContain("Try again");
});

test("a stop asks Codex to interrupt its turn", async () => {
  const folder = newFolder();
  const log = join(folder, "log");
  const controller = new AbortController();
  setTimeout(() => {
    controller.abort();
  }, 700);
  const events = await run(
    engine(),
    request("hang", { agentFolder: folder, environment: { FAKE_CODEX_LOG: log }, signal: controller.signal }),
  );
  expect(events.at(-1)).toMatchObject({ kind: "turn_failed", stopped: true });
  while (sent(log, "turn/interrupt") === undefined) await Bun.sleep(20);
});

test("a used-up plan says when it opens again, from the program's own numbers or its words", () => {
  const now = new Date(2026, 11, 22, 9, 30);
  const seconds = (hours: number): number => now.getTime() / 1000 + hours * 3600;
  const iso = (hours: number): string => new Date(seconds(hours) * 1000).toISOString();
  const error = { message: "You've hit your usage limit.", codexErrorInfo: "usageLimitExceeded" };
  const reset = resetOf({
    rateLimits: {
      primary: { usedPercent: 100, resetsAt: seconds(2) },
      secondary: { usedPercent: 40, resetsAt: seconds(90) },
    },
  });
  expect(failureOf(error, reset, now).limit).toEqual({ kind: "wait", until: iso(2) });
  const words = { ...error, message: "You've hit your usage limit. Try again in 3 hours." };
  expect(failureOf(words, null, now).limit).toEqual({ kind: "wait", until: iso(3) });
  expect(failureOf(error, null, now).limit).toEqual({ kind: "wait" });
  expect(resetOf({ rateLimits: { primary: { usedPercent: 12, resetsAt: 5 }, secondary: null } })).toBeNull();
  const spent = failureOf({ message: "no", codexErrorInfo: "organizationSpendLimitExceeded" }, null, now);
  expect(spent.limit).toEqual({ kind: "credit" });
  expect(failureOf({ message: "Hi", codexErrorInfo: "other" }, null, now).limit).toBeUndefined();
});

const started = async (level: TurnLevel, options = ""): Promise<Record<string, unknown>> => {
  const log = join(newFolder(), "log");
  const events = await run(
    engine(options),
    request("Hello", { environment: { FAKE_CODEX_LOG: log }, level }),
  );
  expect(events.at(-1)?.kind).toBe("turn_finished");
  const { model, effort } = sent(log, "turn/start") ?? {};
  return { model, effort };
};

test("each level picks a model and an effort that the account has", async () => {
  expect(await started({ level: "normal", changed: false })).toEqual({});
  expect(await started({ level: "basic", changed: false })).toEqual({ model: "gpt-6-luna", effort: "low" });
  expect(await started({ level: "maximum", changed: false })).toEqual({ effort: "xhigh" });
  // The thread remembers the small model.
  expect(await started({ level: "maximum", changed: true })).toEqual({
    model: "gpt-6.3-astra",
    effort: "xhigh",
  });
  expect(await started({ level: "normal", changed: true })).toEqual({
    model: "gpt-6.3-astra",
    effort: "low",
  });
});

test("a Codex that lists no models still answers", async () => {
  expect(await started({ level: "basic", changed: false }, "no-models")).toEqual({});
});

test("the model of the person's own settings counts as normal", () => {
  const models = [
    { model: "a", isDefault: true, defaultReasoningEffort: "low", supportedReasoningEfforts: [] },
    {
      model: "b",
      isDefault: false,
      defaultReasoningEffort: "medium",
      supportedReasoningEfforts: [{ reasoningEffort: "high" }],
    },
  ];
  const config = { model: "b", model_reasoning_effort: "high" };
  expect(chooseModel(models, config, { level: "normal", changed: true })).toEqual({
    model: "b",
    effort: "high",
  });
  expect(chooseModel(models, config, { level: "maximum", changed: false })).toEqual({ effort: "high" });
  // With no small model, the usual one.
  expect(chooseModel(models, config, { level: "basic", changed: false })).toEqual({ model: "b" });
});
