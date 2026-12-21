import { isTurnEnd, type EngineEvent, type TurnEvent } from "../../shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../shared/engine-port.ts";

export interface GuardedTurnOptions {
  readonly turnId: string;
  readonly now?: () => Date;
}

// Runs one turn of any engine and keeps the promise of the port: the stream ends with exactly one
// `turn_finished` or `turn_failed`, whatever the adapter does. Each event gets its turn, a
// sequence number and a time.
export async function* runGuardedTurn(
  engine: EnginePort,
  request: TurnRequest,
  options: GuardedTurnOptions,
): AsyncGenerator<TurnEvent> {
  const now = options.now ?? ((): Date => new Date());
  let seq = 0;
  const stamp = (event: EngineEvent): TurnEvent => {
    seq += 1;
    return { ...event, turnId: options.turnId, seq, at: now().toISOString() };
  };
  try {
    for await (const event of engine.runTurn(request)) {
      yield stamp(event);
      if (isTurnEnd(event)) return;
    }
  } catch (error) {
    yield stamp({ kind: "turn_failed", reason: error instanceof Error ? error.message : String(error) });
    return;
  }
  yield stamp({ kind: "turn_failed", reason: "The engine stopped without an answer." });
}
