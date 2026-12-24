// A scripted `agy`, for tests: `--version`, `acp` and `acp --login`, with message shapes recorded
// from agy 1.6.1. The prompt picks what the turn does. FAKE_AGY holds options: "logged-out",
// "offline". FAKE_AGY_LOG names a file for what it got.
import { appendFileSync } from "node:fs";

type Json = Record<string, unknown>;
const options = (process.env["FAKE_AGY"] ?? "").split(",");
const args = process.argv.slice(2);
const log = (line: string): void => {
  const file = process.env["FAKE_AGY_LOG"];
  if (file !== undefined) appendFileSync(file, `${line}\n`);
};

if (args[0] === "--version") {
  console.log("1.6.1");
  process.exit(0);
}
if (args.includes("--login")) {
  if (options.includes("offline")) {
    console.error("couldn't log in: dial tcp: lookup oauth2.googleapis.com: no such host");
    process.exit(1);
  }
  console.log("Open this link in a browser to log in with Google:\n");
  console.log("  https://accounts.google.com/o/oauth2/auth?client_id=1&state=2\n");
  console.log(
    "Then paste the authorization code, or the full URL of the page you land on, and press Enter:\n",
  );
  for await (const line of console) {
    if (line === "good") process.exit(0);
    console.error('couldn\'t log in: token exchange failed: oauth2: "invalid_grant" "Malformed auth code."');
    process.exit(1);
  }
}

const say = (message: Json): void =>
  void process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
const waiting = new Map<string, (result: Json) => void>();
let lastAsk = 0;
const ask = (method: string, params: Json): Promise<Json> => {
  lastAsk += 1;
  const id = String(lastAsk);
  say({ id, method, params });
  return new Promise((resolve) => waiting.set(id, resolve));
};

let sessionId = "";
let thinking = "high";
// The shape of the ACP page about the options of a session, with the ids of Antigravity's own page.
const configOptions = (): Json[] =>
  options.includes("no-options")
    ? []
    : [
        { id: "model", category: "model", type: "select", currentValue: "neon", options: [] },
        {
          id: "thought_level",
          category: "thought_level",
          type: "select",
          currentValue: thinking,
          options: [{ group: "all", name: "All", options: ["Low", "Medium", "High", "Extra"].map(levelOf) }],
        },
      ];
function levelOf(name: string): Json {
  return { value: name === "Extra" ? "xhigh" : name.toLowerCase(), name };
}
let cancelled: (() => void) | null = null;
const update = (value: Json): void => say({ method: "session/update", params: { sessionId, update: value } });
const text = (value: string, messageId = "step-1"): void =>
  update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: value }, messageId });

async function tool(call: Json): Promise<string> {
  const base = { toolCallId: crypto.randomUUID(), ...call };
  update({ sessionUpdate: "tool_call", ...base, status: "in_progress" });
  update({ sessionUpdate: "tool_call_update", ...base, status: "pending" });
  const { outcome } = await ask("session/request_permission", {
    sessionId,
    toolCall: { ...base, status: "pending" },
    options: [
      { optionId: "allow", name: "Allow", kind: "allow_once" },
      { optionId: "deny", name: "Deny", kind: "reject_once" },
    ],
  });
  const picked = String((outcome as Json)["optionId"]);
  const status = picked === "allow" ? "completed" : "failed";
  const content = [{ type: "content", content: { type: "text", text: "ok" } }];
  update({ sessionUpdate: "tool_call_update", ...base, status, content });
  return picked;
}

const command = (line: string): Json => ({
  name: "run_command",
  kind: "execute",
  title: line,
  rawInput: { CommandLine: line },
});
const file = (name: string, kind: string, path: string): Json => ({
  name,
  kind,
  title: `File ${path}`,
  locations: [{ path }],
  rawInput: { Path: path },
});

const done = (stopReason = "end_turn"): Json => ({
  stopReason,
  usage: { inputTokens: 10, outputTokens: 3 },
});

const questionForm = {
  type: "object",
  properties: {
    q1: {
      type: "string",
      title: "How long?",
      oneOf: [
        { const: "1", title: "Short" },
        { const: "2", title: "Long" },
      ],
    },
    q1_other: { type: "string", title: "Other" },
    q2: {
      type: "array",
      title: "Which?",
      items: {
        anyOf: [
          { const: "1", title: "A" },
          { const: "2", title: "B" },
        ],
      },
    },
    q2_other: { type: "string", title: "Other" },
  },
};

async function turn(prompt: string): Promise<Json> {
  const [word = "", rest = ""] = prompt.split(/:(.*)/s);
  switch (word) {
    case "approval":
      text(await tool(command("cp exam.pdf /elsewhere/exam.pdf")), "step-2");
      return done();
    case "command":
      text(await tool(command(rest)));
      return done();
    case "write":
      text(await tool(file("write_file", "edit", rest)));
      return done();
    case "read":
      text(await tool(file("read_file", "read", rest)));
      return done();
    case "web":
      text(await tool({ name: "read_url", kind: "fetch", title: "Page", rawInput: { Url: rest } }));
      return done();
    case "workflow": {
      const rawInput = { Description: "Count the marks", Script: "..." };
      await tool({ name: "run_workflow", kind: "other", title: "Run run_workflow", rawInput });
      return done();
    }
    case "tool":
      text(await tool({ name: "calendar", kind: "other", title: "Add an event", rawInput: {} }));
      return done();
    case "words-question":
    case "question":
      if (word === "words-question") text("Let me ask you first.");
      update({ sessionUpdate: "tool_call", toolCallId: "q", name: "ask_question", status: "in_progress" });
      text(
        JSON.stringify(
          await ask("elicitation/create", {
            sessionId,
            mode: "form",
            message: "The agent has 2 questions.",
            requestedSchema: questionForm,
          }),
        ),
      );
      return done();
    case "error":
      text(`\n⚠ agent executor error: generating and executing: ${rest}\n`);
      return { stopReason: "end_turn" };
    case "stop":
      return done(rest);
    case "crash":
      process.stderr.write("panic: broken\n");
      return process.exit(2);
    case "hang":
      await new Promise<void>((resolve) => (cancelled = resolve));
      return done("cancelled");
    default:
      text("You ");
      text(`said: ${prompt}`);
      return done();
  }
}

class Refusal extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

async function answer(method: string, params: Json): Promise<Json> {
  if (method === "initialize") return { protocolVersion: 1, agentCapabilities: {} };
  if (options.includes("logged-out")) throw new Refusal(-32000, "Authentication required");
  switch (method) {
    case "session/new":
      sessionId = crypto.randomUUID();
      thinking = "high";
      return { sessionId, configOptions: configOptions() };
    case "session/resume":
      if (params["sessionId"] === "lost") throw new Refusal(-32603, "Failed to read session lost");
      sessionId = String(params["sessionId"]);
      thinking = "low";
      return { configOptions: configOptions() };
    case "session/set_config_option":
      if (options.includes("refuses-options")) throw new Refusal(-32602, "invalid params");
      return { configOptions: configOptions() };
    case "session/prompt":
      sessionId = String(params["sessionId"]);
      return turn((params["prompt"] as { text: string }[])[0]?.text ?? "");
    default:
      return {};
  }
}

log(JSON.stringify({ args }));
for await (const line of console) {
  log(line);
  const message = JSON.parse(line) as Json;
  const { id, method } = message;
  if (method === "session/cancel") (cancelled as (() => void) | null)?.();
  if (typeof method !== "string") waiting.get(String(id))?.((message["result"] ?? {}) as Json);
  else if (id !== undefined)
    void answer(method, message["params"] as Json).then(
      (result) => say({ id, result }),
      (error: unknown) => {
        const refusal = error as Refusal;
        say({ id, error: { code: refusal.code, message: refusal.message } });
      },
    );
}
