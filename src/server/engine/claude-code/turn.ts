// One Claude Code turn through the Agent SDK, which runs the installed `claude` program in the
// agent's folder. The program's own permission check calls `canUseTool`; there the shared policy
// lets actions inside the folder run, and asks the person about the rest.
import type {
  AccountInfo,
  CanUseTool,
  Options,
  PermissionResult,
  SDKMessage,
  SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import type { EngineEvent, EngineQuestion, QuestionAnswer } from "../../../shared/engine-events.ts";
import type { TurnRequest } from "../../../shared/engine-port.ts";
import { createChannel } from "../channel.ts";
import { accountRefusal, mapSdkMessages } from "./map.ts";
import { describeTool } from "./tools.ts";

// The SDK's `query`, with the prompt as a stream of messages: the turn sends its prompt only after
// it read the program's account.
export type QueryFunction = (args: {
  prompt: AsyncIterable<SDKUserMessage>;
  options: Options;
}) => AsyncIterable<SDKMessage> & {
  accountInfo(): Promise<AccountInfo>;
};

export interface ClaudeTurnOptions {
  // The `claude` program. Null: not installed.
  readonly program: string | null;
  readonly query: QueryFunction;
  readonly platform?: NodeJS.Platform;
  // Agent Hub's own environment; the request's environment goes on top of it.
  readonly environment?: Readonly<Record<string, string>>;
}

const questionTool = "AskUserQuestion";

// The questions of the AskUserQuestion tool, in the port's words.
export function questionsOf(input: Record<string, unknown>): EngineQuestion[] {
  const raw = Array.isArray(input["questions"]) ? (input["questions"] as unknown[]) : [];
  return raw.flatMap((item): EngineQuestion[] => {
    if (typeof item !== "object" || item === null) return [];
    const entry = item as Record<string, unknown>;
    const options = Array.isArray(entry["options"]) ? (entry["options"] as unknown[]) : [];
    return [
      {
        question: typeof entry["question"] === "string" ? entry["question"] : "",
        header: typeof entry["header"] === "string" ? entry["header"] : "",
        multiSelect: entry["multiSelect"] === true,
        options: options.map((option) => {
          const value = (typeof option === "object" && option !== null ? option : {}) as Record<
            string,
            unknown
          >;
          return {
            label: typeof value["label"] === "string" ? value["label"] : "",
            description: typeof value["description"] === "string" ? value["description"] : "",
          };
        }),
      },
    ];
  });
}

// The tool's answers: each question's text, to the labels picked or the person's own words.
export function answersFor(
  questions: readonly EngineQuestion[],
  answers: readonly QuestionAnswer[],
): Record<string, string> {
  const result: Record<string, string> = {};
  questions.forEach((question, index) => {
    const answer = answers[index];
    if (answer === undefined) return;
    const own = answer.other?.trim() ?? "";
    result[question.question] =
      own !== "" ? own : answer.selected.map((picked) => question.options[picked]?.label ?? "").join(", ");
  });
  return result;
}

function fail(reason: string): EngineEvent {
  return { kind: "turn_failed", reason };
}

export async function* runClaudeTurn(
  request: TurnRequest,
  options: ClaudeTurnOptions,
): AsyncGenerator<EngineEvent> {
  if (options.program === null) {
    yield fail("Claude Code is not installed on this computer. Install it in Settings.");
    return;
  }
  const environment = { ...options.environment, ...request.environment };
  const events = createChannel<EngineEvent>();
  // The conversation, once the program names it: a stop still names it.
  let session: string | null = request.history.kind === "continue" ? request.history.engineSessionId : null;
  // The questions that wait for the person: a stop closes them.
  const open = new Set<string>();
  let count = 0;
  const nextId = (): string => {
    count += 1;
    return `claude-${String(count)}`;
  };

  const canUseTool: CanUseTool = async (toolName, input): Promise<PermissionResult> => {
    const requestId = nextId();
    if (toolName === questionTool) {
      const questions = questionsOf(input);
      events.push({ kind: "approval_needed", requestId, toolName, summary: "", questions });
      open.add(requestId);
      const outcome = await request.askQuestions(questions);
      open.delete(requestId);
      if (typeof outcome === "string") {
        events.push({
          kind: "approval_resolved",
          requestId,
          answer: "deny",
          ...(outcome === "expired" ? { timedOut: true as const } : {}),
        });
        return { behavior: "deny", message: "The person did not answer the questions." };
      }
      events.push({ kind: "approval_resolved", requestId, answer: "allow", answers: outcome });
      return { behavior: "allow", updatedInput: { ...input, answers: answersFor(questions, outcome) } };
    }
    const action = describeTool(toolName, input, request.agentFolder, options.platform);
    if (request.fullTrust || action.inside) return { behavior: "allow", updatedInput: input };
    events.push({
      kind: "approval_needed",
      requestId,
      toolName,
      summary: action.summary,
      actionKind: action.kind,
    });
    open.add(requestId);
    const answer = await request.requestApproval({
      requestId,
      toolName,
      summary: action.summary,
      actionKind: action.kind,
    });
    open.delete(requestId);
    events.push({ kind: "approval_resolved", requestId, answer });
    return answer === "allow"
      ? { behavior: "allow", updatedInput: input }
      : { behavior: "deny", message: "The person did not allow this action." };
  };

  const abortController = new AbortController();
  const onAbort = (): void => {
    // A stop ends the turn at once, also while a question waits for the person.
    for (const requestId of open) {
      events.push({ kind: "approval_resolved", requestId, answer: "deny", stopped: true });
    }
    open.clear();
    events.push({
      kind: "turn_failed",
      reason: "The turn was stopped.",
      stopped: true,
      ...(session === null ? {} : { engineSessionId: session }),
    });
    abortController.abort();
  };
  if (request.signal.aborted) onAbort();
  else request.signal.addEventListener("abort", onAbort, { once: true });

  const sdkOptions: Options = {
    pathToClaudeCodeExecutable: options.program,
    cwd: request.agentFolder,
    env: { ...environment, CLAUDE_AGENT_SDK_CLIENT_APP: "agenthub" },
    includePartialMessages: true,
    // The agent's own CLAUDE.md, skills and settings, and the person's, as in Claude Code itself.
    settingSources: ["user", "project", "local"],
    permissionMode: request.fullTrust ? "bypassPermissions" : "default",
    allowDangerouslySkipPermissions: request.fullTrust,
    abortController,
    canUseTool,
    ...(request.history.kind === "continue" ? { resume: request.history.engineSessionId } : {}),
  };

  // The prompt waits until the account is known; the input stays open until the turn ends, since
  // the program's permission questions travel on the same line.
  let release: (send: boolean) => void = () => undefined;
  const gate = new Promise<boolean>((resolve) => {
    release = resolve;
  });
  let endInput: () => void = () => undefined;
  const inputEnded = new Promise<void>((resolve) => {
    endInput = resolve;
  });
  async function* input(): AsyncGenerator<SDKUserMessage> {
    if (!(await gate)) return;
    yield {
      type: "user",
      message: { role: "user", content: request.prompt },
      parent_tool_use_id: null,
      session_id: session ?? "",
    } as SDKUserMessage;
    await inputEnded;
  }

  // The SDK stream and the permission callbacks meet in one ordered channel.
  const pump = (async (): Promise<void> => {
    try {
      const messages = options.query({ prompt: input(), options: sdkOptions });
      // Anthropic's terms: no Claude subscription in a third-party program. Nothing is sent before this.
      const refusal = accountRefusal(await messages.accountInfo());
      if (refusal !== null) {
        release(false);
        events.push({ kind: "turn_failed", reason: refusal, loginExpired: true });
        return;
      }
      release(true);
      for await (const event of mapSdkMessages(messages, {
        folder: request.agentFolder,
        ...(options.platform === undefined ? {} : { platform: options.platform }),
      })) {
        if (event.kind === "session_started") session = event.engineSessionId;
        events.push(event);
        if (event.kind === "turn_failed" || event.kind === "turn_finished") break;
      }
    } catch (error) {
      // The program's own words go in the detail; the person reads a plain line first.
      const words = error instanceof Error ? error.message : String(error);
      events.push({
        kind: "turn_failed",
        reason: `Claude stopped before it answered. Try again. (${words.slice(0, 300)})`,
        ...(session === null ? {} : { engineSessionId: session }),
      });
    } finally {
      release(false);
      events.close();
    }
  })();

  try {
    for await (const event of events.values) {
      yield event;
      if (event.kind === "turn_failed" || event.kind === "turn_finished") return;
    }
  } finally {
    request.signal.removeEventListener("abort", onAbort);
    endInput();
    // Stops the program. A callback that still waits for the person is left to end with it.
    abortController.abort();
    void pump.catch(() => undefined);
  }
}
