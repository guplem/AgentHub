// One Pi turn: `pi --mode rpc` in the agent's folder, with Agent Hub's approval and question
// extensions. Each tool call arrives as a `confirm` dialog; the shared policy answers it.
// Adapted from Eva (guplem/eva, MIT).
import { join } from "node:path";
import { limitOf } from "../limits.ts";
import type { FailureHint } from "../push-turn.ts";
import type { EngineEvent, TurnUsage } from "../../../shared/engine-events.ts";
import type { TurnRequest } from "../../../shared/engine-port.ts";
import { answersFor, questionsOf } from "../questions.ts";
import { approvalTitle, questionTitle } from "./extensions.ts";
import type { PiProcess, PiRecord, PiStarter } from "./process.ts";
import { withoutAnthropicLogin } from "./program.ts";
import type { TurnLevel } from "../../../shared/levels.ts";
import { describePiTool } from "./tools.ts";

export interface PiTurnOptions {
  // The command that starts pi. Null: not installed.
  readonly command: readonly string[] | null;
  readonly start: PiStarter;
  // Where Agent Hub keeps pi's conversations.
  readonly sessionsFolder: string;
  // How long pi thinks by itself.
  readonly usualThinking?: () => string;
  // Writes the extensions to disk, and gives their files.
  readonly extensionFiles: () => { readonly approval: string; readonly question: string };
  readonly environment: Readonly<Record<string, string>>;
  readonly platform?: NodeJS.Platform;
  readonly newSessionId?: () => string;
  readonly stopGraceMs?: number;
}

interface PiMessage {
  readonly role?: string;
  readonly content?: readonly { readonly type: string; readonly text?: string }[];
  readonly stopReason?: string;
  readonly errorMessage?: string;
  readonly usage?: { readonly input?: number; readonly output?: number };
}

const promptRequestId = "agenthub-prompt";
// Asked after a model error: pi may retry by itself, and says so before it answers this.
const settleRequestId = "agenthub-settle";
const noAnswer = "The person did not answer. Ask in your reply as plain text, then wait.";

function textOf(content: unknown): string {
  if (typeof content === "string") return content.slice(0, 2000);
  if (!Array.isArray(content)) return "";
  return content
    .map((part: unknown) =>
      typeof part === "object" && part !== null && "text" in part && typeof part.text === "string"
        ? part.text
        : "",
    )
    .join("\n")
    .slice(0, 2000);
}

function parseCall(message: unknown): { toolName: string; input: Record<string, unknown> } {
  try {
    const value = JSON.parse(String(message)) as { toolName?: unknown; input?: unknown };
    return {
      toolName: typeof value.toolName === "string" ? value.toolName : "unknown",
      input:
        typeof value.input === "object" && value.input !== null
          ? (value.input as Record<string, unknown>)
          : {},
    };
  } catch {
    return { toolName: "unknown", input: {} };
  }
}

// Pi remembers the level in the conversation, and never in its settings when it comes from here. The
// model is the one that the person chose in pi: a cheaper one could be of another account.
function thinking(turn: TurnLevel | undefined, usual: string): string[] {
  if (turn === undefined || (turn.level === "normal" && !turn.changed)) return [];
  return ["--thinking", { basic: "low", normal: usual, maximum: "xhigh" }[turn.level]];
}

// The command line of one turn. A conversation is always a path: a bare name makes pi search.
export function piArguments(
  sessionFile: string,
  sessionsFolder: string,
  extensions: { approval: string; question: string },
  level?: TurnLevel,
  usualThinking = "medium",
): string[] {
  return [
    "--mode",
    "rpc",
    "--session",
    sessionFile,
    "--session-dir",
    sessionsFolder,
    // No update check at each start.
    "--offline",
    "-e",
    extensions.approval,
    "-e",
    extensions.question,
    ...thinking(level, usualThinking),
  ];
}

export async function* runPiTurn(request: TurnRequest, options: PiTurnOptions): AsyncGenerator<EngineEvent> {
  if (options.command === null) {
    yield { kind: "turn_failed", reason: "Pi is not installed on this computer. Install it in Settings." };
    return;
  }
  const session =
    request.history.kind === "continue"
      ? request.history.engineSessionId
      : (options.newSessionId ?? (() => crypto.randomUUID()))();
  yield { kind: "session_started", engineSessionId: session };
  const stopped: EngineEvent = {
    kind: "turn_failed",
    reason: "The turn was stopped.",
    stopped: true,
    engineSessionId: session,
  };
  let pi: PiProcess;
  try {
    pi = options.start(
      [
        ...options.command,
        ...piArguments(
          join(options.sessionsFolder, `${session}.jsonl`),
          options.sessionsFolder,
          options.extensionFiles(),
          request.level,
          options.usualThinking?.(),
        ),
      ],
      {
        cwd: request.agentFolder,
        environment: withoutAnthropicLogin({ ...options.environment, ...request.environment }),
      },
    );
  } catch (error) {
    yield {
      kind: "turn_failed",
      reason: `Pi could not start. ${error instanceof Error ? error.message : String(error)}`,
      engineSessionId: session,
    };
    return;
  }

  // The answers to pi's dialogs come while the records go on, so they wait in this list.
  const side: EngineEvent[] = [];
  let wake: (() => void) | null = null;
  const push = (event: EngineEvent): void => {
    side.push(event);
    wake?.();
  };
  const open = new Set<string>();
  let hardStop: ReturnType<typeof setTimeout> | undefined;
  const onAbort = (): void => {
    for (const id of open) push({ kind: "approval_resolved", requestId: id, answer: "deny", stopped: true });
    open.clear();
    pi.send({ type: "abort" });
    hardStop ??= setTimeout(() => {
      void pi.close(0);
    }, options.stopGraceMs ?? 10_000);
    wake?.();
  };

  const answer = async (record: PiRecord): Promise<void> => {
    const id = record["id"];
    if (typeof id !== "string") return;
    if (record["method"] === "editor" && record["title"] === questionTitle) {
      let input: Record<string, unknown> = {};
      try {
        input = JSON.parse(String(record["prefill"])) as Record<string, unknown>;
      } catch {
        // An unreadable form gets no answer: the model asks in plain text.
      }
      const questions = questionsOf(input);
      push({ kind: "approval_needed", requestId: id, toolName: "AskUserQuestion", summary: "", questions });
      open.add(id);
      // Any failure still answers pi: an open dialog would hold the turn.
      const outcome = await request.askQuestions(questions).catch(() => "declined" as const);
      if (!open.delete(id)) return;
      const reply =
        typeof outcome === "string" ? { refused: noAnswer } : { answers: answersFor(questions, outcome) };
      push(
        typeof outcome === "string"
          ? {
              kind: "approval_resolved",
              requestId: id,
              answer: "deny",
              ...(outcome === "expired" ? { timedOut: true as const } : {}),
            }
          : { kind: "approval_resolved", requestId: id, answer: "allow", answers: outcome },
      );
      pi.send({ type: "extension_ui_response", id, value: JSON.stringify(reply) });
      return;
    }
    if (record["method"] !== "confirm" || record["title"] !== approvalTitle) {
      // Any other dialog, such as one of the person's own pi extensions, never holds the turn.
      pi.send({ type: "extension_ui_response", id, cancelled: true });
      return;
    }
    const call = parseCall(record["message"]);
    const action = describePiTool(call.toolName, call.input, request.agentFolder, options.platform);
    if (request.fullTrust || action.inside) {
      pi.send({ type: "extension_ui_response", id, confirmed: true });
      return;
    }
    push({
      kind: "approval_needed",
      requestId: id,
      toolName: call.toolName,
      summary: action.summary,
      actionKind: action.kind,
    });
    open.add(id);
    const decision = await request
      .requestApproval({
        requestId: id,
        toolName: call.toolName,
        summary: action.summary,
        actionKind: action.kind,
      })
      .catch(() => "deny" as const);
    if (!open.delete(id)) return;
    push({ kind: "approval_resolved", requestId: id, answer: decision });
    pi.send({ type: "extension_ui_response", id, confirmed: decision === "allow" });
  };

  request.signal.addEventListener("abort", onAbort, { once: true });
  // Read at each use: a stop can come at any await.
  const isStopped = (): boolean => request.signal.aborted;
  const usage: { inputTokens: number; outputTokens: number } = { inputTokens: 0, outputTokens: 0 };
  let answers = 0;
  let end: EngineEvent | null = null;
  // A model error that pi may still retry.
  let pendingError: string | null = null;
  try {
    if (request.signal.aborted) {
      yield stopped;
      return;
    }
    pi.send({ id: promptRequestId, type: "prompt", message: request.prompt });
    const records = pi.records[Symbol.asyncIterator]();
    let next = records.next();
    for (;;) {
      // Wait for pi's next record, or for an answer of the person, or for a stop.
      const woken = new Promise<"woken">((resolve) => {
        wake = () => {
          resolve("woken");
        };
      });
      const got = side.length > 0 || isStopped() ? "woken" : await Promise.race([next, woken]);
      wake = null;
      for (const event of side.splice(0)) yield event;
      if (isStopped()) {
        yield stopped;
        return;
      }
      if (got === "woken") continue;
      if (got.done === true) break;
      next = records.next();
      const record = got.value;
      const type = record["type"];
      if (type === "response" && record["id"] === promptRequestId && record["success"] === false) {
        const error = typeof record["error"] === "string" ? record["error"] : "";
        end = {
          kind: "turn_failed",
          reason: plainError(error),
          engineSessionId: session,
          ...hintOf(error),
        };
      } else if (type === "response" && record["id"] === settleRequestId && pendingError !== null) {
        end = {
          kind: "turn_failed",
          reason: plainError(pendingError),
          engineSessionId: session,
          ...hintOf(pendingError),
        };
      } else if (type === "auto_retry_start") {
        pendingError = null;
      } else if (type === "message_update") {
        const update = record["assistantMessageEvent"] as { type?: unknown; delta?: unknown } | undefined;
        if (update?.type === "text_delta" && typeof update.delta === "string" && update.delta !== "") {
          yield { kind: "text_delta", text: update.delta };
        }
      } else if (type === "message_end") {
        const message = record["message"] as PiMessage | undefined;
        if (message?.role !== "assistant") continue;
        usage.inputTokens += message.usage?.input ?? 0;
        usage.outputTokens += message.usage?.output ?? 0;
        const text = (message.content ?? [])
          .filter((part) => part.type === "text")
          .map((part) => part.text ?? "")
          .join("");
        answers += 1;
        if (text !== "") yield { kind: "text", text, messageId: `${session}:${String(answers)}` };
      } else if (type === "tool_execution_start") {
        const name = String(record["toolName"]);
        const input = (
          typeof record["args"] === "object" && record["args"] !== null ? record["args"] : {}
        ) as Record<string, unknown>;
        yield {
          kind: "tool_started",
          toolUseId: String(record["toolCallId"]),
          name,
          summary: describePiTool(name, input, request.agentFolder, options.platform).summary,
          input: JSON.stringify(input).slice(0, 2000),
        };
      } else if (type === "tool_execution_end") {
        const result = record["result"] as { content?: unknown } | undefined;
        yield {
          kind: "tool_finished",
          toolUseId: String(record["toolCallId"]),
          isError: record["isError"] === true,
          output: textOf(result?.content ?? result),
        };
      } else if (type === "extension_ui_request") {
        void answer(record).catch(() => undefined);
      } else if (type === "agent_end") {
        const last = [...((record["messages"] ?? []) as PiMessage[])]
          .reverse()
          .find((item) => item.role === "assistant");
        if (last?.stopReason === "error") {
          // pi may retry by itself: the turn ends only if the settle answer comes first.
          pendingError = last.errorMessage ?? "";
          pi.send({ id: settleRequestId, type: "get_state" });
        } else if (last?.stopReason === "aborted") {
          end = stopped;
        } else {
          end = { kind: "turn_finished", engineSessionId: session, usage: usage satisfies TurnUsage };
        }
      }
      if (end !== null) break;
    }
    for (const event of side.splice(0)) yield event;
    yield (
      end ?? {
        kind: "turn_failed",
        reason: `Pi stopped before it answered. ${pi.stderrTail().trim().split("\n").at(-1) ?? ""}`.trim(),
        engineSessionId: session,
      }
    );
  } finally {
    clearTimeout(hardStop);
    request.signal.removeEventListener("abort", onAbort);
    void pi.close(5_000);
  }
}

const loginWords =
  /api key|unauthori[sz]ed|401|invalid.*key|authentication|not logged in|no credentials|no model|\/login/i;

function hintOf(message: string): FailureHint {
  const limit = limitOf(message);
  if (limit !== null) return { limit };
  return loginWords.test(message) ? { loginExpired: true } : {};
}

function plainError(message: string): string {
  const words = message.slice(0, 300);
  if (limitOf(message) !== null) return `The AI service reached its limit. (${words})`;
  if (loginWords.test(words)) return `The Pi login does not work. Log in again. (${words})`;
  return words === ""
    ? "Pi stopped with an error. Try again."
    : `Pi stopped with an error. Try again. (${words})`;
}
