// One Antigravity turn: an `agy acp` in the agent's folder, a new or resumed session, and one
// prompt in it.
import type { EngineEvent } from "../../../shared/engine-events.ts";
import type { TurnRequest } from "../../../shared/engine-port.ts";
import { recordOf, RpcClosedError, RpcError, textOf } from "../../platform/json-rpc.ts";
import type { PipeProcessStarter } from "../../platform/pipe-process.ts";
import { pushTurn, type PushTurn } from "../push-turn.ts";
import { short, type FolderView } from "../words.ts";
import { authenticationRequired, type AcpTurnEnd } from "./acp.ts";
import { limitOf } from "../limits.ts";
import { setLevel } from "./level.ts";
import { createMapper, describeCall, failureOf, formContent, formFields, loginFailed } from "./map.ts";
import { openAntigravity } from "./program.ts";

export interface AntigravityTurnOptions {
  // The command that starts the program. Null: not installed.
  readonly command: readonly string[] | null;
  readonly start: PipeProcessStarter;
  readonly platform: NodeJS.Platform;
  // Agent Hub's own environment; the request's environment goes on top of it.
  readonly environment: Readonly<Record<string, string>>;
}

const closeTimeoutMs = 3_000;

export async function* runAntigravityTurn(
  request: TurnRequest,
  options: AntigravityTurnOptions,
): AsyncGenerator<EngineEvent> {
  const { command } = options;
  if (command === null) {
    yield {
      kind: "turn_failed",
      reason: "Antigravity is not installed on this computer. Install it in Settings.",
    };
    return;
  }
  yield* pushTurn(request, "antigravity", (turn) => work(turn, request, { ...options, command }));
}

async function work(
  turn: PushTurn,
  request: TurnRequest,
  options: AntigravityTurnOptions & { readonly command: readonly string[] },
): Promise<void> {
  const view: FolderView = { folder: request.agentFolder, platform: options.platform };
  const mapper = createMapper(view);
  let session = "";
  // The person said no, and the agent has written nothing since.
  const no = { silent: false };
  try {
    const client = await openAntigravity(
      {
        command: options.command,
        start: options.start,
        cwd: request.agentFolder,
        environment: { ...options.environment, ...request.environment },
      },
      {
        update: (sessionId, update) => {
          if (sessionId !== session) return;
          for (const event of mapper.map(update)) {
            if (event.kind === "text_delta") no.silent = false;
            turn.emit(event);
          }
        },
        permission: async (call) => {
          const action = describeCall(call, view);
          const ok = action.inside || (await turn.approve(textOf(call["name"]) || "tool", action));
          no.silent = !ok;
          return ok;
        },
        form: async (form) => {
          const schema = recordOf(form["requestedSchema"]);
          const fields = formFields(schema);
          if (fields === null) return null;
          const answers = await turn.ask(
            "question",
            fields.map((field) => field.question),
          );
          return answers === null ? null : formContent(fields, answers, schema);
        },
      },
      request.fullTrust ? ["--dangerously-skip-permissions"] : [],
    );
    const stop = (): void => {
      if (session !== "") client.cancel(session);
      void client.close(closeTimeoutMs);
    };
    if (turn.signal.aborted) {
      stop();
      return;
    }
    turn.signal.addEventListener("abort", stop, { once: true });
    if (request.history.kind === "continue") {
      await client.resumeSession(request.history.engineSessionId, request.agentFolder);
      session = request.history.engineSessionId;
    } else session = await client.newSession(request.agentFolder);
    turn.emit({ kind: "session_started", engineSessionId: session });
    // The person's own setting can be a mode that decides by itself about actions outside the folder.
    if (!request.fullTrust) await client.setMode(session, "default");
    await setLevel(client, session, request.agentFolder, request.level);
    const end = await client.prompt(session, request.prompt);
    // Antigravity ends the turn after a no, with no word: say why.
    if (no.silent && end.stopReason === "end_turn")
      turn.emit({
        kind: "notice",
        text: "Antigravity stopped because you did not allow that action. Tell it how to go on.",
      });
    finish(turn, session, end, mapper);
  } catch (error) {
    if (error instanceof RpcError && error.code === authenticationRequired) {
      turn.fail(loginFailed, { loginExpired: true });
      return;
    }
    const words = short(error instanceof Error ? error.message : String(error), 300);
    if (error instanceof RpcError && limitOf(words) !== null) {
      const { reason, ...hint } = failureOf(words);
      turn.fail(reason, hint);
      return;
    }
    const line =
      error instanceof RpcClosedError
        ? "The Antigravity program stopped. Try again."
        : "Antigravity could not answer. Try again.";
    turn.fail(`${line} (${words})`);
  }
}

const ends: Readonly<Record<string, string>> = {
  max_tokens: "The answer grew too long. Ask again in smaller steps.",
  max_turn_requests: "The task grew too long. Ask again in smaller steps.",
  refusal: "Antigravity refused to answer this. Ask in another way.",
};

function finish(
  turn: PushTurn,
  session: string,
  end: AcpTurnEnd,
  mapper: ReturnType<typeof createMapper>,
): void {
  for (const event of mapper.flush()) turn.emit(event);
  const failure = mapper.failure();
  if (failure !== null) {
    const { reason, ...hint } = failure;
    turn.fail(reason, hint);
    return;
  }
  if (end.stopReason !== "end_turn") {
    turn.fail(ends[end.stopReason] ?? "Antigravity stopped before it finished. Try again.");
    return;
  }
  const count = (name: string): number => (typeof end.usage[name] === "number" ? end.usage[name] : 0);
  turn.emit({
    kind: "turn_finished",
    engineSessionId: session,
    usage:
      Object.keys(end.usage).length === 0
        ? null
        : { inputTokens: count("inputTokens"), outputTokens: count("outputTokens") },
  });
}
