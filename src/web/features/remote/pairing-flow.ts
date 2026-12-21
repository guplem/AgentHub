import type { PairingStarted, PairingState } from "../../../shared/remote.ts";
import { ApiRequestError } from "../../app/api.ts";

// What the waiting device shows.
export type PairingView =
  | { readonly kind: "starting" }
  | { readonly kind: "waiting"; readonly code: string }
  | { readonly kind: "denied" }
  | { readonly kind: "expired" }
  // Too many codes in a short time, or the computer is out of reach.
  | { readonly kind: "failed"; readonly reason: "too_many" | "unreachable" };

export interface PairingPlace {
  readonly start: () => Promise<PairingStarted>;
  readonly claim: (id: string, secret: string) => Promise<PairingState>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
  readonly onView: (view: PairingView) => void;
  readonly pollMs?: number;
}

const reason = (error: unknown): "too_many" | "unreachable" =>
  error instanceof ApiRequestError && error.status === 429 ? "too_many" : "unreachable";

// Asks for a code, then asks every few seconds whether the person allowed it. Resolves true once
// the device is paired (its cookie is set), false when the flow ended another way or was cancelled.
export async function runPairing(place: PairingPlace, cancelled: () => boolean): Promise<boolean> {
  place.onView({ kind: "starting" });
  let started: PairingStarted;
  try {
    started = await place.start();
  } catch (error) {
    if (!cancelled()) place.onView({ kind: "failed", reason: reason(error) });
    return false;
  }
  const endsAt = Date.parse(started.expiresAt);
  place.onView({ kind: "waiting", code: started.code });
  let failures = 0;
  for (;;) {
    await place.sleep(place.pollMs ?? 2000);
    if (cancelled()) return false;
    let state: PairingState["state"];
    try {
      state = (await place.claim(started.id, started.secret)).state;
      failures = 0;
    } catch (error) {
      // The computer may be out of reach for a moment; keep the code on screen.
      failures += 1;
      // About half a minute, such as a phone that moves from Wi-Fi to mobile data.
      if (failures < 15) continue;
      place.onView({ kind: "failed", reason: reason(error) });
      return false;
    }
    if (cancelled()) return false;
    if (state === "allowed") return true;
    if (state === "denied") {
      place.onView({ kind: "denied" });
      return false;
    }
    if (state === "expired" || place.now() >= endsAt) {
      place.onView({ kind: "expired" });
      return false;
    }
  }
}
