// A scripted `codex`, for tests: `--version`, `login status` and `app-server`, with message shapes
// recorded from codex-cli 0.179.0. The prompt picks what the turn does. FAKE_CODEX holds options:
// "logged-out", "no-browser-login", "login-refused". FAKE_CODEX_LOG names a file for what it got.
import { appendFileSync } from "node:fs";

type Json = Record<string, unknown>;
const options = (process.env["FAKE_CODEX"] ?? "").split(",");
const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("codex-cli 0.179.0");
  process.exit(0);
}
if (args[0] === "login") {
  console.log(options.includes("logged-out") ? "Not logged in" : "Logged in using ChatGPT");
  process.exit(options.includes("logged-out") ? 1 : 0);
}

const say = (message: Json): void => void process.stdout.write(`${JSON.stringify(message)}\n`);
const waiting = new Map<number, (result: Json) => void>();
let lastAsk = -1;
const ask = (method: string, params: Json): Promise<Json> => {
  lastAsk += 1;
  const id = lastAsk;
  say({ method, id, params });
  return new Promise((resolve) => waiting.set(id, resolve));
};

const efforts = (...names: string[]): Json[] => names.map((reasoningEffort) => ({ reasoningEffort }));
// Recorded from codex-cli 0.180.0, shorter.
const models: Json[] = [
  {
    model: "gpt-6.3-astra",
    description: "Our most capable and intuitive model.",
    isDefault: true,
    upgrade: null,
    defaultReasoningEffort: "low",
    supportedReasoningEfforts: efforts("low", "medium", "high", "xhigh", "max", "ultra"),
  },
  {
    model: "gpt-5.6-luna",
    description: "Legacy fast model for simpler tasks.",
    isDefault: false,
    upgrade: "gpt-6-luna",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: efforts("low", "medium"),
  },
  {
    model: "gpt-6-luna",
    description: "Fast and affordable model for easier tasks.",
    isDefault: false,
    upgrade: null,
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: efforts("low", "medium", "high"),
  },
];
let threadId = "";
let turns = 0;
let steered: ((text: string) => void) | null = null;
const item = (phase: "started" | "completed", value: Json): void =>
  say({ method: `item/${phase}`, params: { threadId, turnId: `u${String(turns)}`, item: value } });
const completed = (status: string, error: Json | null = null): void =>
  say({
    method: "turn/completed",
    params: { threadId, turn: { id: `u${String(turns)}`, items: [], status, error } },
  });
const reply = (text: string): void => {
  const id = `m${String(turns)}-${crypto.randomUUID().slice(0, 4)}`;
  item("started", { type: "agentMessage", id, text: "", questions: null });
  say({ method: "item/agentMessage/delta", params: { threadId, itemId: id, delta: text } });
  item("completed", { type: "agentMessage", id, text, questions: null });
  say({
    method: "thread/tokenUsage/updated",
    params: {
      threadId,
      turnId: `u${String(turns)}`,
      tokenUsage: { last: { inputTokens: 10, outputTokens: 3 }, total: {} },
    },
  });
};

async function command(line: string, extra: Json = {}): Promise<string> {
  const base = {
    type: "commandExecution",
    id: `c-${crypto.randomUUID().slice(0, 4)}`,
    command: `/bin/bash -lc '${line}'`,
    cwd: process.cwd(),
    commandActions: [{ type: "unknown", command: line }],
  };
  item("started", { ...base, status: "inProgress", aggregatedOutput: null, exitCode: null });
  const { decision } = await ask("item/commandExecution/requestApproval", {
    ...base,
    threadId,
    itemId: base.id,
    ...extra,
  });
  item("completed", {
    ...base,
    status: decision === "accept" ? "completed" : "declined",
    aggregatedOutput: decision === "accept" ? "ok\n" : null,
  });
  return String(decision);
}

async function turn(prompt: string): Promise<void> {
  turns += 1;
  say({
    method: "turn/started",
    params: { threadId, turn: { id: `u${String(turns)}`, status: "inProgress" } },
  });
  const [word = "", rest = ""] = prompt.split(/:(.*)/s);
  switch (word) {
    case "approval":
      reply(await command("cp exam.pdf /elsewhere/exam.pdf", { reason: "Copy it outside?" }));
      break;
    case "command":
      reply(await command(rest));
      break;
    case "network":
      reply(await command("curl x", { networkApprovalContext: { host: "example.com", protocol: "https" } }));
      break;
    case "escalated":
      reply(await command(rest, { reason: null }));
      break;
    case "retry":
    case "file": {
      const change = {
        type: "fileChange",
        id: "f1",
        changes: [{ path: rest, kind: { type: "add" }, diff: "hello\n" }],
      };
      item("started", { ...change, status: "inProgress" });
      const { decision } = await ask("item/fileChange/requestApproval", {
        threadId,
        itemId: "f1",
        reason: word === "retry" ? "command failed; retry without sandbox?" : null,
        grantRoot: null,
      });
      item("completed", { ...change, status: decision === "accept" ? "completed" : "declined" });
      break;
    }
    case "permissions":
      reply(
        JSON.stringify(
          await ask("item/permissions/requestApproval", {
            threadId,
            itemId: "p1",
            reason: null,
            permissions:
              rest === "all"
                ? {
                    network: { enabled: true },
                    fileSystem: {
                      read: null,
                      write: null,
                      entries: [{ path: { type: "path", path: "/elsewhere" }, access: "write" }],
                    },
                  }
                : { network: null, fileSystem: { read: ["/elsewhere"], write: null } },
          }),
        ),
      );
      break;
    case "tool":
      reply(
        JSON.stringify(
          await ask("mcpServer/elicitation/request", {
            threadId,
            serverName: "calendar",
            mode: "form",
            message: "Allow calendar to add an event?",
            requestedSchema: { type: "object", properties: {} },
          }),
        ),
      );
      break;
    case "question":
      reply(
        JSON.stringify(
          await ask("item/tool/requestUserInput", {
            threadId,
            questions: [
              {
                id: "len",
                header: "Length",
                question: "How long?",
                options: [
                  { label: "Short", description: "" },
                  { label: "Long", description: "b" },
                ],
              },
            ],
          }),
        ),
      );
      break;
    case "async-question": {
      const answer = new Promise<string>((resolve) => (steered = resolve));
      const value = {
        type: "agentMessage",
        id: "q1",
        text: "How long?\n- Short\n- Long",
        questions: [{ title: "How long?", options: ["Short", "Long"] }],
      };
      item("started", value);
      item("completed", value);
      if (rest === "steer") reply(`Got ${await answer}`);
      steered = null;
      break;
    }
    case "helper":
      say({
        method: "item/started",
        params: { threadId: "other", item: { type: "agentMessage", id: "h", text: "" } },
      });
      say({ method: "item/agentMessage/delta", params: { threadId: "other", itemId: "h", delta: "secret" } });
      say({
        method: "turn/completed",
        params: { threadId: "other", turn: { id: "h", status: "completed" } },
      });
      reply("Mine");
      break;
    case "error":
      say({
        method: "error",
        params: { threadId, willRetry: true, error: { message: "Reconnecting... 1/5" } },
      });
      completed("failed", JSON.parse(rest) as Json);
      return;
    case "crash":
      process.stderr.write("thread 'main' panicked\n");
      process.exit(101);
      break;
    case "hang":
      return;
    default:
      reply(`You said: ${prompt}`);
  }
  completed("completed");
}

async function answer(method: string, params: Json): Promise<Json> {
  const input = (params["input"] as { text: string }[] | undefined)?.[0]?.text ?? "";
  switch (method) {
    case "initialize":
      return { userAgent: "fake", platformOs: "linux" };
    case "account/read":
      return options.includes("logged-out")
        ? { account: null, requiresOpenaiAuth: true }
        : { account: { type: "chatgpt", email: null, planType: "plus" }, requiresOpenaiAuth: true };
    case "model/list":
      if (options.includes("no-models")) throw new Error("unknown method");
      return { data: models };
    case "config/read":
      return { config: { model: null, model_reasoning_effort: null } };
    case "windowsSandbox/readiness":
      return { status: "notConfigured" };
    case "thread/start":
      threadId = `t-${crypto.randomUUID()}`;
      return { thread: { id: threadId } };
    case "thread/resume":
      if (params["threadId"] === "lost") throw new Error("no rollout found for thread id lost");
      threadId = String(params["threadId"]);
      setTimeout(() => {
        const last = { inputTokens: 500, outputTokens: 500 };
        say({
          method: "thread/tokenUsage/updated",
          params: { threadId, turnId: "old", tokenUsage: { last } },
        });
      }, 1);
      return { thread: { id: threadId } };
    case "turn/start":
      setTimeout(() => void turn(input), 1);
      return { turn: { id: `u${String(turns + 1)}`, status: "inProgress" } };
    case "turn/steer":
      if (steered === null) throw new Error("no active turn to steer");
      setTimeout(steered, 1, input);
      return { turnId: params["expectedTurnId"] };
    case "account/login/start": {
      if (params["type"] === "chatgpt" && options.includes("no-browser-login"))
        throw new Error("port in use");
      const loginId = `l-${String(params["type"])}`;
      const end = (id: string, success: boolean): void =>
        say({
          method: "account/login/completed",
          params: { loginId: id, success, error: success ? null : "Login was not completed" },
        });
      setTimeout(() => {
        end("an-older-login", false);
        end(loginId, !options.includes("login-refused"));
      }, 30);
      return params["type"] === "chatgpt"
        ? { type: "chatgpt", loginId, authUrl: "https://auth.openai.com/oauth/authorize?x=1" }
        : {
            type: "chatgptDeviceCode",
            loginId,
            verificationUrl: "https://auth.openai.com/codex/device",
            userCode: "ABCD-12345",
          };
    }
    default:
      return {};
  }
}

for await (const line of console) {
  const message = JSON.parse(line) as Json;
  const log = process.env["FAKE_CODEX_LOG"];
  if (log !== undefined) appendFileSync(log, `${line}\n`);
  const { id, method } = message;
  if (typeof method === "string") {
    if (id === undefined) continue;
    try {
      say({ id, result: await answer(method, message["params"] as Json) });
    } catch (error) {
      say({ id, error: { code: -32600, message: (error as Error).message } });
    }
  } else waiting.get(id as number)?.((message["result"] ?? {}) as Json);
}
