// One ChatGPT turn: a `codex app-server` in the agent's folder, a new or resumed thread, and one
// turn in it.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { EngineEvent, TurnUsage } from "../../../shared/engine-events.ts";
import type { TurnRequest } from "../../../shared/engine-port.ts";
import { recordOf, RpcClosedError, textOf, type RpcPeer, type RpcRecord } from "../../platform/json-rpc.ts";
import type { PipeProcessStarter } from "../../platform/pipe-process.ts";
import { pushTurn, type PushTurn } from "../push-turn.ts";
import { short, type FolderView } from "../words.ts";
import { answerRequest } from "./approvals.ts";
import { answerTimeoutMs, openAppServer } from "./client.ts";
import { levelParams } from "./level.ts";
import {
  answerText,
  asyncQuestions,
  failureOf,
  itemCompleted,
  itemStarted,
  loginFailed,
  resetOf,
} from "./map.ts";

export interface CodexTurnOptions {
  // The command that starts the program. Null: not installed.
  readonly command: readonly string[] | null;
  readonly start: PipeProcessStarter;
  readonly platform: NodeJS.Platform;
  // Agent Hub's own environment; the request's environment goes on top of it.
  readonly environment: Readonly<Record<string, string>>;
}

const closeTimeoutMs = 3_000;

export async function* runCodexTurn(
  request: TurnRequest,
  options: CodexTurnOptions,
): AsyncGenerator<EngineEvent> {
  const { command } = options;
  if (command === null) {
    yield {
      kind: "turn_failed",
      reason: "The ChatGPT program is not installed on this computer. Install it in Settings.",
    };
    return;
  }
  yield* pushTurn(request, "codex", (turn) =>
    work(turn, request, { ...options, command }).catch((error: unknown) => {
      failWith(turn, error);
    }),
  );
}

async function work(
  turn: PushTurn,
  request: TurnRequest,
  options: CodexTurnOptions & { readonly command: readonly string[] },
): Promise<void> {
  const shown: FolderView = { folder: request.agentFolder, platform: options.platform };
  const items = new Map<string, RpcRecord>();
  let threadId = "";
  let turnId: string | null = null;
  let usage: TurnUsage | null = null;
  // Questions whose answer the model does not have yet: the turn waits for them.
  let asking = 0;
  let completed = false;
  let end: () => void = () => undefined;
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });

  const turns = new Set<string>();
  // When the plan works again, once it is used up.
  let resetsAt: number | null = null;

  const peer: RpcPeer = await openAppServer(
    {
      command: options.command,
      start: options.start,
      cwd: request.agentFolder,
      environment: { ...options.environment, ...request.environment },
    },
    {
      request: (method, params) =>
        answerRequest(method, params, { turn, options: shown, item: (id) => items.get(id) ?? {} }),
      notification: (method, params) => {
        receive(method, params);
      },
    },
  );
  const stop = (): void => {
    if (turnId !== null) void peer.request("turn/interrupt", { threadId, turnId }).catch(() => undefined);
    void peer.close(closeTimeoutMs);
  };
  if (turn.signal.aborted) {
    stop();
    return;
  }
  turn.signal.addEventListener("abort", stop, { once: true });

  let chosen: RpcRecord = {};
  const say = (text: string): RpcRecord => ({ input: [{ type: "text", text, text_elements: [] }] });
  const startTurn = async (text: string): Promise<void> => {
    completed = false;
    await peer.request("turn/start", { threadId, ...say(text), ...chosen }, answerTimeoutMs);
  };
  const finishWhenDone = (): void => {
    if (!completed || asking > 0) return;
    turn.emit({ kind: "turn_finished", engineSessionId: threadId, usage });
    end();
  };

  // The model asked and works on: the answer joins its turn, or starts the next one when it ended.
  const askPerson = async (item: RpcRecord): Promise<void> => {
    const questions = asyncQuestions(item);
    asking += 1;
    const answers = await turn.ask("question", questions);
    if (turn.signal.aborted) return;
    const text =
      answers === null
        ? "I do not want to answer the questions. Go on without the answers."
        : questions.map((one, at) => `${one.question}\n${answerText(one, answers[at])}`).join("\n\n");
    const active = turnId;
    if (active !== null) {
      const joined = await peer
        .request("turn/steer", { threadId, expectedTurnId: active, ...say(text) }, answerTimeoutMs)
        .then(() => true)
        .catch(() => false);
      if (joined) {
        asking -= 1;
        finishWhenDone();
        return;
      }
    }
    asking -= 1;
    await startTurn(text);
  };

  const receive = (method: string, params: RpcRecord): void => {
    const item = recordOf(params["item"]);
    if (method === "account/rateLimits/updated") resetsAt = resetOf(params) ?? resetsAt;
    if (method === "item/started") items.set(textOf(item["id"]), item);
    // A helper agent has its own thread: its questions reach the person, its steps do not.
    if (textOf(params["threadId"]) !== threadId) return;
    switch (method) {
      case "turn/started":
        turnId = textOf(recordOf(params["turn"])["id"]);
        turns.add(turnId);
        break;
      case "item/started":
        for (const event of itemStarted(item, shown)) turn.emit(event);
        break;
      case "item/agentMessage/delta":
        if (textOf(params["delta"]) !== "") turn.emit({ kind: "text_delta", text: textOf(params["delta"]) });
        break;
      case "item/completed":
        for (const event of itemCompleted(item, shown)) turn.emit(event);
        if (item["type"] === "agentMessage" && asyncQuestions(item).length > 0) {
          void askPerson(item).catch((error: unknown) => {
            turn.fail(`ChatGPT did not get the answer. (${short(String(error), 200)})`);
          });
        }
        break;
      case "thread/tokenUsage/updated": {
        // A resumed thread tells the usage of its last turn again.
        if (!turns.has(textOf(params["turnId"]))) break;
        const last = recordOf(recordOf(params["tokenUsage"])["last"]);
        const add = (total: number | undefined, value: unknown): number =>
          (total ?? 0) + (typeof value === "number" ? value : 0);
        usage = {
          inputTokens: add(usage?.inputTokens, last["inputTokens"]),
          outputTokens: add(usage?.outputTokens, last["outputTokens"]),
        };
        break;
      }
      case "turn/completed": {
        const done = recordOf(params["turn"]);
        turnId = null;
        if (done["status"] === "completed") {
          completed = true;
          finishWhenDone();
          break;
        }
        const { reason, ...hint } = failureOf(recordOf(done["error"]), resetsAt);
        turn.fail(reason, hint);
        end();
        break;
      }
      default:
        break;
    }
  };

  const account = await peer.request("account/read", { refreshToken: false }, answerTimeoutMs);
  if (account["requiresOpenaiAuth"] === true && (account["account"] ?? null) === null) {
    turn.fail(loginFailed, { loginExpired: true });
    return;
  }
  // Codex finds skills in `.agents/skills`, where Agent Hub keeps pointers. When the folder
  // refuses those, it reads the agent's own `skills/`.
  const skills = join(request.agentFolder, "skills");
  if (existsSync(skills) && !existsSync(join(request.agentFolder, ".agents", "skills")))
    await peer.request("skills/extraRoots/set", { extraRoots: [skills] }, answerTimeoutMs);
  const setup = {
    cwd: request.agentFolder,
    sandbox: request.fullTrust ? "danger-full-access" : "workspace-write",
    // Also with full trust, where the answer is yes at once: "never" would make Codex refuse some
    // commands, such as `rm -rf`, with no question.
    approvalPolicy: "on-request",
    approvalsReviewer: "user",
    ...(await windowsSandbox(peer, options.platform)),
  };
  const opened =
    request.history.kind === "new"
      ? await peer.request("thread/start", setup, answerTimeoutMs)
      : await peer.request(
          "thread/resume",
          { threadId: request.history.engineSessionId, ...setup },
          answerTimeoutMs,
        );
  threadId = textOf(recordOf(opened["thread"])["id"]);
  turn.emit({ kind: "session_started", engineSessionId: threadId });
  chosen = await levelParams(peer, request.level);
  await startTurn(request.prompt);
  await Promise.race([ended, peer.closed]);
  turn.fail("ChatGPT stopped before it finished. Try again.");
}

function failWith(turn: PushTurn, error: unknown): void {
  const words = short(error instanceof Error ? error.message : String(error), 300);
  const line =
    error instanceof RpcClosedError
      ? "The ChatGPT program stopped. Try again."
      : "ChatGPT could not start the answer. Try again.";
  turn.fail(`${line} (${words})`);
}

// On Windows Codex needs a sandbox of its own to run commands freely in the folder. When none is
// set up, this one needs no administrator.
async function windowsSandbox(peer: RpcPeer, platform: NodeJS.Platform): Promise<RpcRecord> {
  if (platform !== "win32") return {};
  const ready = await peer.request("windowsSandbox/readiness", {}, answerTimeoutMs).catch(() => null);
  return ready?.["status"] === "ready" ? {} : { config: { "windows.sandbox": "unelevated" } };
}
