// The one vocabulary that crosses the engine port. An engine adapter emits these payloads; the
// core stamps each one with its turn, a sequence number and a time (`TurnEvent`).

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

export type EngineEvent =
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
      readonly questions?: readonly EngineQuestion[];
    }
  | {
      readonly kind: "approval_resolved";
      readonly requestId: string;
      readonly answer: "allow" | "deny";
      readonly answers?: readonly QuestionAnswer[];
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
