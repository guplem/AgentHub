import type { EngineEvent } from "../../shared/engine-events.ts";
import type { EngineName, EnginePort, TurnRequest } from "../../shared/engine-port.ts";

// A scripted engine for tests, the demo and work without any AI program. The prompt picks the
// script: it contains "tool", "approval", "question" or "fail"; anything else gets a plain reply.

export interface FakeEngineOptions {
  readonly name?: EngineName;
  // The pause between text pieces, so the demo looks alive. 0 in tests.
  readonly delayMs?: number;
}

const reply = "Done. I made a short exercise with six questions, and the answers for you.";

function pieces(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [text];
}

export function createFakeEngine(options: FakeEngineOptions = {}): EnginePort {
  const delay = options.delayMs ?? 0;
  const pause = (): Promise<void> => (delay > 0 ? Bun.sleep(delay) : Promise.resolve());

  async function* say(text: string, request: TurnRequest): AsyncGenerator<EngineEvent> {
    for (const piece of pieces(text)) {
      if (request.signal.aborted) return;
      await pause();
      yield { kind: "text_delta", text: piece };
    }
    yield { kind: "text", text, messageId: crypto.randomUUID() };
  }

  async function* script(request: TurnRequest): AsyncGenerator<EngineEvent> {
    const prompt = request.prompt.toLowerCase();
    if (prompt.includes("tool")) {
      yield { kind: "tool_started", toolUseId: "tool-1", name: "Read", summary: "Reads notes.md" };
      await pause();
      yield { kind: "tool_finished", toolUseId: "tool-1", isError: false, output: "Six notes." };
    }
    if (prompt.includes("approval")) {
      const approval = {
        requestId: "approval-1",
        toolName: "Write",
        summary: "Write to Documents/exam.pdf",
        actionKind: "write-outside",
      };
      yield { kind: "approval_needed", ...approval };
      const answer = await request.requestApproval(approval);
      yield { kind: "approval_resolved", requestId: approval.requestId, answer };
    }
    if (prompt.includes("question")) {
      const questions = [
        {
          question: "How long should the exercise be?",
          header: "Length",
          options: [
            { label: "Short", description: "Three questions" },
            { label: "Long", description: "Ten questions" },
          ],
          multiSelect: false,
        },
      ];
      yield {
        kind: "approval_needed",
        requestId: "question-1",
        toolName: "AskUserQuestion",
        summary: "",
        questions,
      };
      const outcome = await request.askQuestions(questions);
      yield {
        kind: "approval_resolved",
        requestId: "question-1",
        answer: typeof outcome === "string" ? "deny" : "allow",
        ...(typeof outcome === "string" ? {} : { answers: outcome }),
      };
    }
    if (prompt.includes("fail")) {
      yield { kind: "text_delta", text: "Let me" };
      yield { kind: "turn_failed", reason: "The fake engine failed on purpose." };
      return;
    }
    yield* say(reply, request);
    if (request.signal.aborted) {
      yield { kind: "turn_failed", reason: "The turn was stopped." };
      return;
    }
    const session =
      request.history.kind === "continue" ? request.history.engineSessionId : crypto.randomUUID();
    yield {
      kind: "turn_finished",
      engineSessionId: `fake-${session}`,
      usage: { inputTokens: 10, outputTokens: 20 },
    };
  }

  return {
    name: options.name ?? "claude-code",
    runTurn: (request) => script(request),
    status: () => Promise.resolve({ installed: true, loggedIn: true, version: "fake" }),
  };
}
