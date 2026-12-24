import { expect, test } from "bun:test";
import { createPiEngine } from "../../../../../src/server/engine/pi/index.ts";
import type { PiStarter } from "../../../../../src/server/engine/pi/process.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../../src/shared/engine-port.ts";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { engineContract } from "../contract.ts";
import { scriptedPi, type PiScript, type Started } from "./scripted.ts";

const work = mkdtempSync(join(tmpdir(), "agenthub-pi-"));

function engine(script: PiScript = {}, started?: Started, start?: PiStarter): EnginePort {
  return createPiEngine({
    environment: {},
    platform: "linux",
    homeFolder: "/home/ana",
    workFolder: work,
    locate: () => "/home/ana/.local/bin/pi",
    run: () => Promise.resolve({ exitCode: 0, stdout: "pi 1.2.3", stderr: "" }),
    start: start ?? scriptedPi(script, started),
    readLogin: () => '{"openrouter":{"type":"api_key"}}',
    readSettings: () => null,
  });
}

engineContract("pi", () => engine(), { plain: "Hello", approval: "approval please" });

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

test("pi runs in rpc mode with Agent Hub's extensions and a conversation file", async () => {
  const started: Started = { commands: [], sent: [] };
  await run(
    engine({}, started),
    request("Hello", { history: { kind: "continue", engineSessionId: "s-old" } }),
  );
  const command = started.commands[0] ?? [];
  expect(command.slice(0, 3)).toEqual(["/home/ana/.local/bin/pi", "--mode", "rpc"]);
  expect(command).toContain(join(work, "sessions", "s-old.jsonl"));
  expect(command.filter((word) => word === "-e")).toHaveLength(2);
});

test("a write inside the folder is allowed with no question", async () => {
  let asked = 0;
  const started: Started = { commands: [], sent: [] };
  await run(
    engine({ outside: "/home/ana/agents/class/exports/a.pdf" }, started),
    request("approval", {
      requestApproval: () => {
        asked += 1;
        return Promise.resolve("deny");
      },
    }),
  );
  expect(asked).toBe(0);
  expect(started.sent.find((record) => record["type"] === "extension_ui_response")).toMatchObject({
    confirmed: true,
  });
});

test("a write outside asks with its kind, and a no blocks the tool", async () => {
  const started: Started = { commands: [], sent: [] };
  const events = await run(
    engine({}, started),
    request("approval", { requestApproval: () => Promise.resolve("deny") }),
  );
  expect(events.find((event) => event.kind === "approval_needed")).toMatchObject({
    actionKind: "write-outside",
  });
  expect(started.sent.find((record) => record["type"] === "extension_ui_response")).toMatchObject({
    confirmed: false,
  });
});

test("full trust allows outside actions with no question", async () => {
  const events = await run(engine(), request("approval", { fullTrust: true }));
  expect(events.some((event) => event.kind === "approval_needed")).toBe(false);
});

test("a model error with a key problem asks to log in again", async () => {
  const events = await run(
    engine({
      reply: (_prompt, send) => {
        send({
          type: "agent_end",
          messages: [{ role: "assistant", stopReason: "error", errorMessage: "401 Invalid API key" }],
        });
      },
    }),
    request("Hello"),
  );
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.loginExpired).toBe(true);
});

test("the question tool shows the questions and sends the answers back as JSON", async () => {
  const started: Started = { commands: [], sent: [] };
  const questions = [
    { question: "Length?", header: "Length", options: [{ label: "Short" }, { label: "Long" }] },
  ];
  let finish: () => void = () => undefined;
  const events = await run(
    engine(
      {
        reply: (_prompt, send) => {
          send({
            type: "extension_ui_request",
            id: "q1",
            method: "editor",
            title: "agenthub-questions",
            prefill: JSON.stringify({ questions }),
          });
          finish = () => {
            send({ type: "agent_end", messages: [{ role: "assistant", stopReason: "stop" }] });
          };
        },
      },
      started,
    ),
    request("Hello", {
      askQuestions: () => {
        setTimeout(() => {
          finish();
        }, 5);
        return Promise.resolve([{ selected: [1] }]);
      },
    }),
  );
  expect(events.map((event) => event.kind)).toContain("approval_resolved");
  const reply = started.sent.find((record) => record["id"] === "q1");
  expect(JSON.parse(String(reply?.["value"]))).toEqual({ answers: { "Length?": "Long" } });
});

test("with no program, the turn says to install it", async () => {
  const port = createPiEngine({
    environment: {},
    platform: "linux",
    homeFolder: "/home/ana",
    workFolder: work,
    locate: () => null,
    run: () => Promise.resolve({ exitCode: 1, stdout: "", stderr: "" }),
    start: scriptedPi(),
    readLogin: () => null,
    readSettings: () => null,
  });
  expect((await run(port, request("Hello"))).at(-1)?.kind).toBe("turn_failed");
  expect(await port.setup.detect()).toEqual({ installed: false, loggedIn: false, version: null });
});

test("detect reads the version and pi's own login file", async () => {
  expect(await engine().setup.detect()).toEqual({ installed: true, loggedIn: true, version: "1.2.3" });
});

test("a model error that pi retries by itself does not end the turn", async () => {
  const events = await run(
    engine({
      reply: (_prompt, send) => {
        send({
          type: "agent_end",
          messages: [{ role: "assistant", stopReason: "error", errorMessage: "429 overloaded" }],
        });
        send({ type: "auto_retry_start" });
        send({
          type: "message_end",
          message: { role: "assistant", content: [{ type: "text", text: "Done" }] },
        });
        send({ type: "agent_end", messages: [{ role: "assistant", stopReason: "stop" }] });
      },
    }),
    request("Hello"),
  );
  expect(events.at(-1)?.kind).toBe("turn_finished");
});

test("a refused prompt with no login asks to log in, in plain words", async () => {
  const events = await run(
    engine({
      reply: (_prompt, send) => {
        send({
          type: "response",
          id: "agenthub-prompt",
          success: false,
          error: "No API key found for openrouter. Use /login",
        });
      },
    }),
    request("Hello"),
  );
  const last = events.at(-1);
  expect(last?.kind === "turn_failed" && last.loginExpired).toBe(true);
  expect(last?.kind === "turn_failed" && last.reason).toStartWith("The Pi login does not work.");
});

test("pi never gets a Claude or Anthropic login from the environment", async () => {
  const started: Started = { commands: [], sent: [], environments: [] };
  await run(engine({}, started), request("Hello", { environment: { ANTHROPIC_API_KEY: "x", PATH: "/bin" } }));
  expect(started.environments?.[0]).toEqual({ PATH: "/bin" });
});

test.each([
  ["429 Rate limit exceeded: free-models-per-day", "wait"],
  ["402 Insufficient credits. Check your API key at openrouter.ai", "credit"],
])("a limit of the service is no login problem: %p", async (errorMessage, kind) => {
  const events = await run(
    engine({
      reply: (_prompt, send) => {
        send({ type: "agent_end", messages: [{ role: "assistant", stopReason: "error", errorMessage }] });
      },
    }),
    request("Hello"),
  );
  const last = events.at(-1);
  expect(last).toMatchObject({ kind: "turn_failed", limit: { kind } });
  expect(last?.kind === "turn_failed" && last.loginExpired).toBeUndefined();
});

test("each level tells pi how long to think", async () => {
  const chosen = async (level: "basic" | "normal" | "maximum", changed: boolean): Promise<unknown> => {
    const started: Started = { commands: [], sent: [] };
    await run(engine({}, started), request("Hello", { level: { level, changed } }));
    const command = started.commands[0] ?? [];
    return command.includes("--thinking") ? command[command.indexOf("--thinking") + 1] : null;
  };
  expect(await chosen("normal", false)).toBeNull();
  expect(await chosen("basic", false)).toBe("low");
  expect(await chosen("maximum", false)).toBe("xhigh");
  expect(await chosen("normal", true)).toBe("medium");
});
