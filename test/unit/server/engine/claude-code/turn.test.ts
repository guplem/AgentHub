import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { usualModel } from "../../../../../src/server/engine/claude-code/level.ts";
import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { createClaudeCodeEngine } from "../../../../../src/server/engine/claude-code/index.ts";
import { answersFor, questionsOf } from "../../../../../src/server/engine/questions.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../../src/shared/engine-port.ts";
import { engineContract } from "../contract.ts";
import { scriptedQuery, type ScriptOptions, type Sent } from "./scripted.ts";

function engine(script: ScriptOptions = {}, seen: Options[] = [], sent?: Sent): EnginePort {
  return createClaudeCodeEngine({
    environment: {},
    platform: "linux",
    homeFolder: "/home/ana",
    locate: () => "/home/ana/.local/bin/claude",
    run: () => Promise.resolve({ exitCode: 0, stdout: "", stderr: "" }),
    startTerminal: () => {
      throw new Error("no terminal in this test");
    },
    query: scriptedQuery(script, seen, sent),
  });
}

engineContract("claude-code", () => engine(), { plain: "Hello", approval: "approval please" });

function request(prompt: string, overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    agentFolder: "/home/ana/agents/class",
    history: { kind: "new" },
    prompt,
    fullTrust: false,
    environment: {},
    requestApproval: () => Promise.resolve("allow"),
    askQuestions: () => Promise.resolve("declined"),
    signal: new AbortController().signal,
    ...overrides,
  };
}

async function run(port: EnginePort, turn: TurnRequest): Promise<EngineEvent[]> {
  const events: EngineEvent[] = [];
  for await (const event of port.runTurn(turn)) events.push(event);
  return events;
}

test("the turn runs in the agent's folder with the installed program, and resumes its session", async () => {
  const seen: Options[] = [];
  await run(engine({}, seen), request("Hello", { history: { kind: "continue", engineSessionId: "s-old" } }));
  expect(seen[0]?.cwd).toBe("/home/ana/agents/class");
  expect(seen[0]?.pathToClaudeCodeExecutable).toBe("/home/ana/.local/bin/claude");
  expect(seen[0]?.resume).toBe("s-old");
  expect(seen[0]?.permissionMode).toBe("default");
});

test("full trust uses the program's bypass mode", async () => {
  const seen: Options[] = [];
  await run(engine({}, seen), request("Hello", { fullTrust: true }));
  expect(seen[0]?.permissionMode).toBe("bypassPermissions");
  expect(seen[0]?.allowDangerouslySkipPermissions).toBe(true);
});

test("a write inside the folder runs without asking", async () => {
  let asked = 0;
  const events = await run(
    engine({ outside: "/home/ana/agents/class/exports/exam.pdf" }),
    request("approval", {
      requestApproval: () => {
        asked += 1;
        return Promise.resolve("allow");
      },
    }),
  );
  expect(asked).toBe(0);
  expect(events.some((event) => event.kind === "approval_needed")).toBe(false);
});

test("a write outside asks with its kind and a short line", async () => {
  const events = await run(engine(), request("approval"));
  const needed = events.find((event) => event.kind === "approval_needed");
  expect(needed).toMatchObject({ actionKind: "write-outside", summary: "Write to /elsewhere/exam.pdf" });
});

test("a turn runs on any login of the program, a subscription too", async () => {
  // The program says "none" for a subscription: it uses no API key.
  for (const apiKeySource of ["none", "/login managed key", "ANTHROPIC_API_KEY"]) {
    const sent: Sent = { prompts: [] };
    const events = await run(engine({ apiKeySource }, [], sent), request("Hello"));
    expect(events.at(-1)?.kind).toBe("turn_finished");
    expect(sent.prompts).toEqual(["Hello"]);
  }
});

test("a turn that was stopped before it began sends nothing", async () => {
  const sent: Sent = { prompts: [] };
  const events = await run(engine({}, [], sent), request("Hello", { signal: AbortSignal.abort() }));
  expect(events.at(-1)).toMatchObject({ kind: "turn_failed", stopped: true });
  await Bun.sleep(1);
  expect(sent.prompts).toEqual([]);
});

test("a stop while the person decides closes the question first", async () => {
  const controller = new AbortController();
  const events = await run(
    engine(),
    request("approval", {
      signal: controller.signal,
      requestApproval: () => {
        controller.abort();
        return new Promise(() => undefined);
      },
    }),
  );
  expect(events.slice(-2).map((event) => event.kind)).toEqual(["approval_resolved", "turn_failed"]);
  expect(events.at(-2)).toMatchObject({ answer: "deny", stopped: true });
});

test("the questions tool: its questions in the port's words, and the answers back", () => {
  const questions = questionsOf({
    questions: [
      {
        question: "Length?",
        header: "Length",
        multiSelect: false,
        options: [
          { label: "Short", description: "3" },
          { label: "Long", description: "10" },
        ],
      },
    ],
  });
  expect(questions[0]?.options.map((option) => option.label)).toEqual(["Short", "Long"]);
  expect(answersFor(questions, [{ selected: [1] }])).toEqual({ "Length?": "Long" });
  expect(answersFor(questions, [{ selected: [0], other: "Five" }])).toEqual({ "Length?": "Five" });
});

test("with no program, the turn says to install it", async () => {
  const port = createClaudeCodeEngine({
    environment: {},
    platform: "linux",
    homeFolder: "/home/ana",
    locate: () => null,
    run: () => Promise.resolve({ exitCode: 1, stdout: "", stderr: "" }),
    startTerminal: () => {
      throw new Error("no terminal");
    },
    query: scriptedQuery(),
  });
  expect((await run(port, request("Hello"))).at(-1)?.kind).toBe("turn_failed");
});

test("each level picks a model or how hard it thinks, and a change takes the small model back", async () => {
  const chosen = async (level: "basic" | "normal" | "maximum", changed: boolean): Promise<unknown[]> => {
    const seen: Options[] = [];
    await run(engine({}, seen), request("Hello", { level: { level, changed } }));
    return [seen[0]?.model, seen[0]?.effort];
  };
  expect(await chosen("normal", false)).toEqual([undefined, undefined]);
  expect(await chosen("basic", false)).toEqual(["haiku", undefined]);
  expect(await chosen("maximum", false)).toEqual([undefined, "xhigh"]);
  expect(await chosen("maximum", true)).toEqual(["default", "xhigh"]);
  expect(await chosen("normal", true)).toEqual(["default", undefined]);
});

test("the usual model is the one that the person set in Claude Code", () => {
  const home = mkdtempSync(join(tmpdir(), "agenthub-claude-"));
  const agent = join(home, "agent");
  const set = (folder: string, model: string): void => {
    mkdirSync(join(folder, ".claude"), { recursive: true });
    writeFileSync(join(folder, ".claude", "settings.json"), JSON.stringify({ model }));
  };
  expect(usualModel(agent, home, {})).toBe("default");
  set(home, "sonnet");
  expect(usualModel(agent, home, {})).toBe("sonnet");
  set(agent, "opus");
  expect(usualModel(agent, home, {})).toBe("opus");
  expect(usualModel(agent, home, { ANTHROPIC_MODEL: "mine" })).toBe("mine");
});
