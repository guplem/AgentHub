import type { RemoteStep } from "../../../shared/remote.ts";

// The screens of the guided setup: four on the computer, one on the phone, then the address.
export type SetupScreen = "install" | "start" | "sign_in" | "https" | "failed" | "phone" | "done";

export const setupTotal = 5;

const computerOrder: Readonly<Record<Exclude<RemoteStep, "ready">, number>> = {
  install: 1,
  start: 2,
  sign_in: 3,
  https: 4,
  failed: 4,
};

// Which screen to show, and its number for "Step 2 of 5". The phone step waits until the
// computer is ready, and ends when the person says the phone is done.
export function setupScreen(step: RemoteStep, phoneDone: boolean): { screen: SetupScreen; number: number } {
  if (step !== "ready") return { screen: step, number: computerOrder[step] };
  return phoneDone ? { screen: "done", number: setupTotal } : { screen: "phone", number: setupTotal };
}
