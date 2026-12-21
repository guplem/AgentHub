// A program can say that it has a login which the service then refuses. This remembers the refusal
// of a turn, so the page offers the login again, until a turn or a new login works.
import type { EngineEvent } from "../../shared/engine-events.ts";
import type { EngineStatus, LoginStep } from "../../shared/engine-setup.ts";

export interface LoginMemory {
  readonly turn: (events: AsyncIterable<EngineEvent>) => AsyncIterable<EngineEvent>;
  readonly status: (status: EngineStatus) => EngineStatus;
  readonly login: (show: (step: LoginStep) => void) => (step: LoginStep) => void;
}

export function createLoginMemory(): LoginMemory {
  let refused = false;
  return {
    turn: async function* (events) {
      for await (const event of events) {
        if (event.kind === "turn_finished") refused = false;
        if (event.kind === "turn_failed" && event.loginExpired === true) refused = true;
        yield event;
      }
    },
    status: (status) => (refused ? { ...status, loggedIn: false } : status),
    login: (show) => (step) => {
      if (step.step === "done") refused = false;
      show(step);
    },
  };
}
