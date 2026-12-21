import { isTurnEnd, type EngineEvent, type TurnEvent } from "../../shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../shared/engine-port.ts";

export interface GuardedTurnOptions {
  readonly turnId: string;
  readonly now?: () => Date;
}

const stopped = Symbol("stopped");

// Runs one turn of any engine and keeps the promise of the port: the stream ends with exactly one
// `turn_finished` or `turn_failed`, whatever the adapter does. Each event gets its turn, a
// sequence number and a time. A stop (the request's signal) ends the turn at once, even when the
// adapter ignores the signal.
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
  // The conversation the turn belongs to, so an end the guard writes can still name it.
  let session = request.history.kind === "continue" ? request.history.engineSessionId : null;
  const failure = (reason: string, extra: { stopped?: true } = {}): EngineEvent => ({
    kind: "turn_failed",
    reason,
    ...extra,
    ...(session === null ? {} : { engineSessionId: session }),
  });
  const stop = (): EngineEvent => failure("The turn was stopped.", { stopped: true });
  const signal = request.signal;
  let onAbort = (): void => undefined;
  const aborted = new Promise<typeof stopped>((resolve) => {
    onAbort = () => {
      resolve(stopped);
    };
    if (signal.aborted) resolve(stopped);
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  const iterator = engine.runTurn(request)[Symbol.asyncIterator]();
  try {
    for (;;) {
      const next = await Promise.race([iterator.next(), aborted]);
      if (next === stopped) {
        yield stamp(stop());
        return;
      }
      if (next.done === true) break;
      if (next.value.kind === "session_started") session = next.value.engineSessionId;
      yield stamp(next.value);
      if (isTurnEnd(next.value)) return;
    }
  } catch (error) {
    // Only an error before the end lands here: after it, the loop has returned. An adapter that
    // throws because the person stopped the turn shows a stop, not an error.
    yield stamp(signal.aborted ? stop() : failure(error instanceof Error ? error.message : String(error)));
    return;
  } finally {
    signal.removeEventListener("abort", onAbort);
    // Lets the adapter clean up. An error in its cleanup never adds a second end event.
    void Promise.resolve(iterator.return?.()).catch(() => undefined);
  }
  yield stamp(signal.aborted ? stop() : failure("The engine stopped without an answer."));
}
