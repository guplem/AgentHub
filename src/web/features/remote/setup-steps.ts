import type { RemoteStep } from "../../../shared/remote.ts";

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

// The page asks Tailscale again on its own only while the person does a step. A failure waits
// for "Try again", and so does a page that nobody sees.
export function shouldPoll(step: RemoteStep | undefined, hidden: boolean): boolean {
  return step !== undefined && step !== "ready" && step !== "failed" && !hidden;
}

// The page runs on this computer, not on a phone through Tailscale.
export function isLocalPage(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}
