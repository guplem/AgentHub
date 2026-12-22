// The one vocabulary that crosses the engine port. An engine adapter emits these payloads; the
// core stamps each one with its turn, a sequence number and a time (`TurnEvent`).

// The kinds of action an agent asks about, outside its own folder. The person's "Do not ask again"
// is stored per agent and per kind, so every adapter must map its tools to these kinds.
export const actionKinds = ["read-outside", "write-outside", "run-command", "network", "other"] as const;
export type ActionKind = (typeof actionKinds)[number];

// A multiple-choice question of the model to the person.
export interface EngineQuestion {
  readonly question: string;
  // A short label for a chip, such as "Format".
  readonly header: string;
  readonly options: readonly { readonly label: string; readonly description: string }[];
  readonly multiSelect: boolean;
}

// The person's answer to one question: the indexes of the picked options, or their own text.
export interface QuestionAnswer {
  readonly selected: readonly number[];
  // The person's own text. It wins over the selected options.
  readonly other?: string;
}

export interface TurnUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

// The AI service refuses more work for now. "wait": the plan's use is spent, and comes back by itself.
// "credit": an account that is billed by use has no money left, so waiting does not help.
export interface EngineLimit {
  readonly kind: "wait" | "credit";
  // When it works again, as an ISO time, only when the service said so.
  readonly until?: string;
}

export type EngineEvent =
  // The engine's conversation is known. Send it as soon as possible, so a stopped or failed turn
  // can still name it and the chat goes on with it.
  | { readonly kind: "session_started"; readonly engineSessionId: string }
  // A piece of the text the model writes now. The block's `text` event replaces the pieces.
  | { readonly kind: "text_delta"; readonly text: string }
  | { readonly kind: "text"; readonly text: string; readonly messageId: string }
  | {
      readonly kind: "tool_started";
      readonly toolUseId: string;
      readonly name: string;
      // A short line a person understands, such as "Reads notes.md".
      readonly summary: string;
      readonly input?: string;
    }
  | {
      readonly kind: "tool_finished";
      readonly toolUseId: string;
      readonly isError: boolean;
      readonly output?: string;
    }
  // The engine waits for the person: an action outside the agent's folder, or questions.
  | {
      readonly kind: "approval_needed";
      readonly requestId: string;
      readonly toolName: string;
      readonly summary: string;
      // Absent for questions, which allow or deny nothing.
      readonly actionKind?: ActionKind;
      readonly questions?: readonly EngineQuestion[];
    }
  | {
      readonly kind: "approval_resolved";
      readonly requestId: string;
      readonly answer: "allow" | "deny";
      readonly answers?: readonly QuestionAnswer[];
      // Nobody answered in time, so the core denied it.
      readonly timedOut?: true;
      // The person stopped the turn while the request waited.
      readonly stopped?: true;
    }
  | { readonly kind: "notice"; readonly text: string }
  | {
      readonly kind: "turn_finished";
      readonly engineSessionId: string;
      readonly usage: TurnUsage | null;
    }
  | {
      readonly kind: "turn_failed";
      readonly reason: string;
      // The engine's login no longer works, so the person must log in again.
      readonly loginExpired?: true;
      readonly limit?: EngineLimit;
      // The person stopped the turn: no error to show.
      readonly stopped?: true;
      // The engine's conversation, when it began before the failure, so the chat can go on with it.
      readonly engineSessionId?: string;
    };

export type TurnEnd = Extract<EngineEvent, { kind: "turn_finished" | "turn_failed" }>;

// An event as the core sends it on: with its turn, its place in the turn and its time.
export type TurnEvent = EngineEvent & {
  readonly turnId: string;
  readonly seq: number;
  readonly at: string;
};

// True for the two kinds that end a turn. Every turn stream ends with exactly one.
export function isTurnEnd(event: EngineEvent): event is TurnEnd {
  return event.kind === "turn_finished" || event.kind === "turn_failed";
}
