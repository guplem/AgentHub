// The engine port: what the core asks of an engine adapter. Four adapters will implement it, each
// driving the vendor's own program, which keeps its own login: Claude Code (Agent SDK), Codex
// (`codex app-server`), Antigravity (`agy acp`) and Pi (`pi --mode rpc`). Shape from Eva.
import type { ActionKind, EngineEvent, EngineQuestion, QuestionAnswer } from "./engine-events.ts";
import type { EngineName } from "./engine-names.ts";
import type { TurnLevel } from "./levels.ts";
import type { EngineSetup } from "./engine-setup.ts";

export { engineNames, type EngineName } from "./engine-names.ts";

// Where the turn's history comes from.
export type TurnHistory =
  // A new conversation.
  | { readonly kind: "new" }
  // Continue the engine's own conversation.
  | { readonly kind: "continue"; readonly engineSessionId: string };

export interface ApprovalRequest {
  readonly requestId: string;
  readonly toolName: string;
  // A short line a person understands, such as "Write to Documents/notes.txt".
  readonly summary: string;
  // The kind of action, for "Do not ask again" per agent and kind.
  readonly actionKind: ActionKind;
}

export type ApprovalAnswer = "allow" | "deny";

// `declined`: the person chose not to answer. `expired`: nobody answered in time, or the turn stopped.
export type QuestionsOutcome = readonly QuestionAnswer[] | "declined" | "expired";

export interface TurnRequest {
  // The agent's folder: the engine works there and acts inside it without asking.
  readonly agentFolder: string;
  readonly history: TurnHistory;
  readonly prompt: string;
  // How much intelligence the person wants. Absent: what the program does by itself.
  readonly level?: TurnLevel;
  // The agent's "full trust" switch: the engine asks nothing, also outside the folder.
  readonly fullTrust: boolean;
  // The whole environment of the engine process.
  readonly environment: Readonly<Record<string, string>>;
  // Asks the person about an action outside the folder, and waits for the answer. The core
  // answers by itself when the agent has full trust or "Do not ask again" for this kind.
  readonly requestApproval: (request: ApprovalRequest) => Promise<ApprovalAnswer>;
  // Shows the model's questions to the person and waits for the answers.
  readonly askQuestions: (questions: readonly EngineQuestion[]) => Promise<QuestionsOutcome>;
  // One signal per turn: it aborts when the person stops this turn.
  readonly signal: AbortSignal;
}

export interface EnginePort {
  readonly name: EngineName;
  // Runs one turn. The stream ends with exactly one `turn_finished` or `turn_failed`;
  // `runGuardedTurn` enforces it for every adapter.
  runTurn(request: TurnRequest): AsyncIterable<EngineEvent>;
  // Detect, install and log in the vendor's program (`engine-setup.ts`).
  readonly setup: EngineSetup;
}
