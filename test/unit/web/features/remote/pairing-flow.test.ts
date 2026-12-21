import { expect, test } from "bun:test";
import type { PairingState } from "../../../../../src/shared/remote.ts";
import { ApiRequestError } from "../../../../../src/web/app/api.ts";
import {
  runPairing,
  type PairingPlace,
  type PairingView,
} from "../../../../../src/web/features/remote/pairing-flow.ts";

function place(
  answers: (PairingState["state"] | Error)[],
  options: { startFails?: boolean } = {},
): { views: PairingView[]; place: PairingPlace } {
  const views: PairingView[] = [];
  let clock = 0;
  return {
    views,
    place: {
      start: () =>
        options.startFails === true
          ? Promise.reject(new ApiRequestError(429, "Too many tries"))
          : Promise.resolve({
              id: "r1",
              code: "AB2C",
              secret: "s",
              expiresAt: new Date(60_000).toISOString(),
            }),
      claim: () => {
        const next = answers.shift() ?? "pending";
        return next instanceof Error ? Promise.reject(next) : Promise.resolve({ state: next });
      },
      sleep: (ms: number) => {
        clock += ms;
        return Promise.resolve();
      },
      now: () => clock,
      onView: (view: PairingView) => void views.push(view),
    },
  };
}

test("the code shows until the person allows the device", async () => {
  const { views, place: p } = place(["pending", "pending", "allowed"]);
  expect(await runPairing(p, () => false)).toBe(true);
  expect(views).toEqual([{ kind: "starting" }, { kind: "waiting", code: "AB2C" }]);
});

test("a denial and an ended code each say so", async () => {
  const denied = place(["denied"]);
  expect(await runPairing(denied.place, () => false)).toBe(false);
  expect(denied.views.at(-1)).toEqual({ kind: "denied" });
  const expired = place(["expired"]);
  await runPairing(expired.place, () => false);
  expect(expired.views.at(-1)).toEqual({ kind: "expired" });
});

test("the code ends by the clock even when the server keeps saying pending", async () => {
  const { views, place: p } = place([]);
  expect(await runPairing(p, () => false)).toBe(false);
  expect(views.at(-1)).toEqual({ kind: "expired" });
});

test("a short outage keeps waiting, a long one fails with the reason", async () => {
  const lost = new Error("Network");
  const short = place([lost, lost, "allowed"]);
  expect(await runPairing(short.place, () => false)).toBe(true);
  const long = place(Array.from({ length: 15 }, () => lost));
  expect(await runPairing(long.place, () => false)).toBe(false);
  expect(long.views.at(-1)).toEqual({ kind: "failed", reason: "unreachable" });
});

test("a failed start shows the reason, and a cancelled flow stops quietly", async () => {
  const failed = place([], { startFails: true });
  await runPairing(failed.place, () => false);
  expect(failed.views.at(-1)).toEqual({ kind: "failed", reason: "too_many" });
  const cancelled = place(["allowed"]);
  expect(await runPairing(cancelled.place, () => true)).toBe(false);
});
