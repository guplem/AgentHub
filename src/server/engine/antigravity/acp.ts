// A client of the Agent Client Protocol (ACP), version 1: JSON-RPC with an agent program, over its
// input and output. It names no vendor, so another ACP program can use it.
// Protocol: https://agentclientprotocol.com/protocol/v1/overview
import {
  connectRpc,
  listOf,
  methodNotFound,
  recordOf,
  RpcError,
  textOf,
  type RpcRecord,
} from "../../platform/json-rpc.ts";
import type { PipeProcess } from "../../platform/pipe-process.ts";

export const authenticationRequired = -32000;

export interface AcpHandlers {
  // One step of the running turn: text, a tool call, a plan.
  readonly update: (sessionId: string, update: RpcRecord) => void;
  // May the agent do this? The client picks the option that fits the answer.
  readonly permission: (toolCall: RpcRecord) => Promise<boolean>;
  // The agent asks for the fields of a form. Null: the person gave no answer.
  readonly form: (request: RpcRecord) => Promise<RpcRecord | null>;
}

export interface AcpTurnEnd {
  // "end_turn", "cancelled", "refusal", "max_tokens" or "max_turn_requests".
  readonly stopReason: string;
  readonly usage: RpcRecord;
}

export interface AcpClient {
  // Throws an `RpcError` with `authenticationRequired` when the program has no login.
  newSession(cwd: string): Promise<string>;
  // Goes on with a session, without sending its earlier messages again.
  resumeSession(sessionId: string, cwd: string): Promise<void>;
  // Picks how the agent asks for permission, such as "default".
  setMode(sessionId: string, modeId: string): Promise<void>;
  // Asks for the saved sessions: a quick way to learn whether the login works.
  listSessions(): Promise<void>;
  prompt(sessionId: string, text: string): Promise<AcpTurnEnd>;
  cancel(sessionId: string): void;
  logout(): Promise<void>;
  // Settles when the program ends.
  readonly closed: Promise<void>;
  close(timeoutMs: number): Promise<void>;
}

const answerTimeoutMs = 60_000;

function choose(params: RpcRecord, allowed: boolean): RpcRecord {
  const wanted = allowed ? ["allow_once", "allow_always"] : ["reject_once", "reject_always"];
  const options = listOf(params["options"]);
  for (const kind of wanted) {
    const option = options.find((one) => one["kind"] === kind);
    if (option !== undefined)
      return { outcome: { outcome: "selected", optionId: textOf(option["optionId"]) } };
  }
  return { outcome: { outcome: "cancelled" } };
}

export async function connectAcp(
  program: PipeProcess,
  client: { readonly name: string; readonly version: string },
  handlers: Partial<AcpHandlers> = {},
): Promise<AcpClient> {
  const peer = connectRpc(program, {
    notification: (method, params) => {
      if (method === "session/update")
        handlers.update?.(textOf(params["sessionId"]), recordOf(params["update"]));
    },
    request: async (method, params) => {
      if (method === "session/request_permission")
        return choose(params, (await handlers.permission?.(recordOf(params["toolCall"]))) ?? false);
      if (method === "elicitation/create" && params["mode"] === "form") {
        const content = (await handlers.form?.(params)) ?? null;
        return content === null ? { action: "decline" } : { action: "accept", content };
      }
      throw new RpcError(methodNotFound, `Agent Hub does not answer ${method}.`);
    },
  });
  try {
    const hello = await peer.request(
      "initialize",
      {
        protocolVersion: 1,
        // The agent program reads and writes the files itself.
        clientCapabilities: {
          fs: { readTextFile: false, writeTextFile: false },
          terminal: false,
          elicitation: { form: {} },
        },
        clientInfo: client,
      },
      answerTimeoutMs,
    );
    if (hello["protocolVersion"] !== 1) throw new Error("The program speaks another protocol version.");
  } catch (error) {
    void peer.close(0);
    throw error;
  }
  return {
    newSession: async (cwd) =>
      textOf((await peer.request("session/new", { cwd, mcpServers: [] }, answerTimeoutMs))["sessionId"]),
    resumeSession: async (sessionId, cwd) => {
      await peer.request("session/resume", { sessionId, cwd, mcpServers: [] }, answerTimeoutMs);
    },
    setMode: async (sessionId, modeId) => {
      await peer.request("session/set_mode", { sessionId, modeId }, answerTimeoutMs);
    },
    listSessions: async () => {
      await peer.request("session/list", {}, answerTimeoutMs);
    },
    // No time limit: a turn takes as long as it takes.
    prompt: async (sessionId, text) => {
      const end = await peer.request("session/prompt", { sessionId, prompt: [{ type: "text", text }] });
      return { stopReason: textOf(end["stopReason"]), usage: recordOf(end["usage"]) };
    },
    cancel: (sessionId) => {
      peer.notify("session/cancel", { sessionId });
    },
    logout: async () => {
      await peer.request("logout", {}, answerTimeoutMs);
    },
    closed: peer.closed,
    close: (timeoutMs) => peer.close(timeoutMs),
  };
}
