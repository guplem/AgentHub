import type { EngineEvent, EngineQuestion } from "../../shared/engine-events.ts";
import type { EngineName, EnginePort, TurnRequest } from "../../shared/engine-port.ts";
import { createFakeSetup, type FakeSetup } from "./fake-setup.ts";

// A scripted engine for tests, the demo and work without any AI program. Words in the prompt pick
// the steps, and several can mix: "tool", "error" (a tool step that fails), "notice", "approval",
// "question", "login" (the login expired), "limit" (the plan is used up), "credit" (no money left), "fail". Anything else gets a plain reply.

export interface FakeEngineOptions {
  readonly name?: EngineName;
  // The pause between text pieces, so the demo looks alive. 0 in tests.
  readonly delayMs?: number;
}

const reply = "Done. I made a short exercise with six questions, and the answers for you.";

const lengthQuestion: EngineQuestion = {
  question: "How long should the exercise be?",
  header: "Length",
  options: [
    { label: "Short", description: "Three questions" },
    { label: "Long", description: "Ten questions" },
  ],
  multiSelect: false,
};

function pieces(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [text];
}

// Waits for the person, or for a stop.
async function untilStopped<T>(signal: AbortSignal, waiting: Promise<T>): Promise<T | "stopped"> {
  if (signal.aborted) return "stopped";
  let onAbort = (): void => undefined;
  const stop = new Promise<"stopped">((resolve) => {
    onAbort = () => {
      resolve("stopped");
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([waiting, stop]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

// The fake engine's setup can be reset, for the demo and the captures.
export interface FakeEnginePort extends EnginePort {
  readonly setup: FakeSetup;
}

export function createFakeEngine(options: FakeEngineOptions = {}): FakeEnginePort {
  const delay = options.delayMs ?? 0;
  const pause = (): Promise<void> => (delay > 0 ? Bun.sleep(delay) : Promise.resolve());

  async function* tool(id: string, failed: boolean): AsyncGenerator<EngineEvent> {
    yield {
      kind: "tool_started",
      toolUseId: id,
      name: "Read",
      summary: "Reads notes.md",
      input: '{"file":"notes.md"}',
    };
    await pause();
    yield failed
      ? { kind: "tool_finished", toolUseId: id, isError: true, output: "notes.md was not found." }
      : { kind: "tool_finished", toolUseId: id, isError: false, output: "Six notes." };
  }

  async function* script(request: TurnRequest): AsyncGenerator<EngineEvent> {
    const prompt = request.prompt.toLowerCase();
    const has = (word: string): boolean => prompt.includes(word);
    const turn = crypto.randomUUID().slice(0, 8);
    const session = request.history.kind === "continue" ? request.history.engineSessionId : `fake-${turn}`;
    const stoppedEnd: EngineEvent = {
      kind: "turn_failed",
      reason: "The turn was stopped.",
      stopped: true,
      engineSessionId: session,
    };
    yield { kind: "session_started", engineSessionId: session };
    if (has("tool")) yield* tool(`${turn}-tool`, false);
    if (has("error")) yield* tool(`${turn}-error`, true);
    if (has("notice")) yield { kind: "notice", text: "The agent's folder has no AGENTS.md." };
    if (has("approval")) {
      const approval = {
        requestId: `${turn}-approval`,
        toolName: "Write",
        summary: "Write to Documents/exam.pdf",
        actionKind: "write-outside" as const,
      };
      yield { kind: "approval_needed", ...approval };
      const answer = await untilStopped(request.signal, request.requestApproval(approval));
      if (answer === "stopped") {
        yield { kind: "approval_resolved", requestId: approval.requestId, answer: "deny", stopped: true };
        yield stoppedEnd;
        return;
      }
      yield { kind: "approval_resolved", requestId: approval.requestId, answer };
    }
    if (has("question")) {
      const requestId = `${turn}-question`;
      yield {
        kind: "approval_needed",
        requestId,
        toolName: "AskUserQuestion",
        summary: "",
        questions: [lengthQuestion],
      };
      const outcome = await untilStopped(request.signal, request.askQuestions([lengthQuestion]));
      if (outcome === "stopped") {
        yield { kind: "approval_resolved", requestId, answer: "deny", stopped: true };
        yield stoppedEnd;
        return;
      }
      yield typeof outcome === "string"
        ? {
            kind: "approval_resolved",
            requestId,
            answer: "deny",
            ...(outcome === "expired" ? { timedOut: true } : {}),
          }
        : { kind: "approval_resolved", requestId, answer: "allow", answers: outcome };
    }
    if (has("login")) {
      yield { kind: "turn_failed", reason: "The login of the AI program expired.", loginExpired: true };
      return;
    }
    if (has("limit") || has("credit")) {
      yield {
        kind: "turn_failed",
        reason: has("credit") ? "Your credit balance is too low." : "You have hit your usage limit.",
        limit: has("credit")
          ? { kind: "credit" }
          : { kind: "wait", until: new Date(Date.now() + 26 * 60 * 60_000).toISOString() },
        engineSessionId: session,
      };
      return;
    }
    if (has("fail")) {
      yield { kind: "text_delta", text: "Let me" };
      yield { kind: "turn_failed", reason: "The fake engine failed on purpose." };
      return;
    }
    for (const piece of pieces(reply)) {
      if (request.signal.aborted) break;
      await pause();
      yield { kind: "text_delta", text: piece };
    }
    if (request.signal.aborted) {
      yield stoppedEnd;
      return;
    }
    yield { kind: "text", text: reply, messageId: `${turn}-message` };
    yield { kind: "turn_finished", engineSessionId: session, usage: { inputTokens: 10, outputTokens: 20 } };
  }

  const name = options.name ?? "claude-code";
  return {
    name,
    runTurn: (request) => script(request),
    setup: createFakeSetup(name, { delayMs: delay }),
  };
}
