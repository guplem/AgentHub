// One turn of an engine whose program sends messages when it wants: the adapter pushes events, and
// asks the person through `approve` and `ask`. A stop closes the open questions, names the
// conversation, and ends the turn at once.
import type {
  ActionKind,
  EngineEvent,
  EngineLimit,
  EngineQuestion,
  QuestionAnswer,
} from "../../shared/engine-events.ts";
import type { TurnRequest } from "../../shared/engine-port.ts";
import { createChannel } from "./channel.ts";

// What the page can do about a failure.
export interface FailureHint {
  readonly loginExpired?: true;
  readonly limit?: EngineLimit;
}

export interface PushTurn {
  readonly emit: (event: EngineEvent) => void;
  // Aborts when the turn ends for any reason: close the program then.
  readonly signal: AbortSignal;
  // Asks about one action outside the folder. With full trust the answer is yes at once.
  readonly approve: (toolName: string, action: { summary: string; kind: ActionKind }) => Promise<boolean>;
  // The person's answers, or null when they gave none.
  readonly ask: (
    toolName: string,
    questions: readonly EngineQuestion[],
  ) => Promise<readonly QuestionAnswer[] | null>;
  // Ends the turn as failed, with a line that a person understands.
  readonly fail: (reason: string, extra?: FailureHint) => void;
}

export async function* pushTurn(
  request: TurnRequest,
  prefix: string,
  work: (turn: PushTurn) => Promise<void>,
): AsyncGenerator<EngineEvent> {
  const events = createChannel<EngineEvent>();
  const ended = new AbortController();
  const open = new Set<string>();
  let session = request.history.kind === "continue" ? request.history.engineSessionId : null;
  let count = 0;
  const nextId = (): string => {
    count += 1;
    return `${prefix}-${String(count)}`;
  };
  const named = (): { engineSessionId?: string } => (session === null ? {} : { engineSessionId: session });
  const fail: PushTurn["fail"] = (reason, extra) => {
    events.push({ kind: "turn_failed", reason, ...extra, ...named() });
  };
  const turn: PushTurn = {
    signal: ended.signal,
    fail,
    emit: (event) => {
      if (event.kind === "session_started") session = event.engineSessionId;
      events.push(event);
    },
    approve: async (toolName, { summary, kind }) => {
      if (request.fullTrust) return true;
      const requestId = nextId();
      events.push({ kind: "approval_needed", requestId, toolName, summary, actionKind: kind });
      open.add(requestId);
      const answer = await request.requestApproval({ requestId, toolName, summary, actionKind: kind });
      // False when a stop closed the question first.
      if (open.delete(requestId)) events.push({ kind: "approval_resolved", requestId, answer });
      return answer === "allow";
    },
    ask: async (toolName, questions) => {
      const requestId = nextId();
      events.push({ kind: "approval_needed", requestId, toolName, summary: "", questions });
      open.add(requestId);
      const outcome = await request.askQuestions(questions);
      const answers = typeof outcome === "string" ? null : outcome;
      if (open.delete(requestId)) {
        events.push({
          kind: "approval_resolved",
          requestId,
          answer: answers === null ? "deny" : "allow",
          ...(answers === null ? {} : { answers }),
          ...(outcome === "expired" ? { timedOut: true as const } : {}),
        });
      }
      return answers;
    },
  };
  const onStop = (): void => {
    for (const requestId of open) {
      events.push({ kind: "approval_resolved", requestId, answer: "deny", stopped: true });
    }
    open.clear();
    events.push({ kind: "turn_failed", reason: "The turn was stopped.", stopped: true, ...named() });
    ended.abort();
  };
  if (request.signal.aborted) onStop();
  else {
    request.signal.addEventListener("abort", onStop, { once: true });
    void work(turn)
      .catch((error: unknown) => {
        fail(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        events.close();
      });
  }
  try {
    for await (const event of events.values) {
      yield event;
      if (event.kind === "turn_failed" || event.kind === "turn_finished") return;
    }
  } finally {
    request.signal.removeEventListener("abort", onStop);
    ended.abort();
  }
}
