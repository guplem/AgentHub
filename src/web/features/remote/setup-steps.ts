import type { RemoteStatus, RemoteStep } from "../../../shared/remote.ts";

// The guided setup: four steps on the computer, then one on the phone, which shows with the
// address once the computer is ready.
export const setupTotal = 5;
export const phoneStepNumber = 5;

const order: Readonly<Record<RemoteStep, number>> = {
  install: 1,
  start: 2,
  sign_in: 3,
  https: 4,
  failed: 4,
  ready: phoneStepNumber,
};

// The number of a step for "Step 2 of 5".
export function stepNumber(step: RemoteStep): number {
  return order[step];
}

// What a press on "I did it" shows. "same": Agent Hub looked, and the step is still not done.
export type Look = "idle" | "looking" | "same" | "failed";

export function lookAfter(before: RemoteStep | undefined, after: RemoteStep): Look {
  return before === after ? "same" : "idle";
}

// The first refusal brings its steps. Only the next one says that they did not help.
export function lookAfterSignIn(before: RemoteStatus["hint"], after: RemoteStatus["hint"]): Look {
  return before !== null && after !== null ? "same" : "idle";
}

// The page asks Tailscale again on its own only while the person does a step. A failure waits
// for "Try again", and so does a page that nobody sees.
export function shouldPoll(step: RemoteStep | undefined, hidden: boolean): boolean {
  return step !== undefined && step !== "ready" && step !== "failed" && !hidden;
}
