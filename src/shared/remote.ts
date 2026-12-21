import { z } from "zod";
import { defineEvent } from "./events.ts";

// The answer code of a request from a device that is not paired yet. The page then shows pairing.
export const pairingRequiredCode = "pairing_required";

// What the page learns about itself before anything else.
export const AccessInfo = z.object({
  // The page runs on the computer itself: it needs no pairing.
  local: z.boolean(),
  // The page may use the app: it is local, or a paired device.
  trusted: z.boolean(),
});
export type AccessInfo = z.infer<typeof AccessInfo>;

// A new device asks to pair. Only that device knows `secret`, which collects the cookie once.
export const PairingStarted = z.object({
  id: z.string(),
  code: z.string(),
  secret: z.string(),
  expiresAt: z.string(),
});
export type PairingStarted = z.infer<typeof PairingStarted>;

export const ClaimBody = z.object({ secret: z.string().min(1).max(200) });

export const PairingState = z.object({ state: z.enum(["pending", "allowed", "denied", "expired"]) });
export type PairingState = z.infer<typeof PairingState>;

// A request as a trusted page sees it. It carries no code: the person types the code that the
// device shows, so a request from someone else cannot pass for theirs.
export const PairingRequest = z.object({
  id: z.string(),
  label: z.string(),
  expiresAt: z.string(),
});
export type PairingRequest = z.infer<typeof PairingRequest>;

export const AllowBody = z.object({ code: z.string().min(1).max(20) });

export const PairedDevice = z.object({
  id: z.string(),
  label: z.string(),
  createdAt: z.string(),
  // The device that asks.
  current: z.boolean(),
});
export type PairedDevice = z.infer<typeof PairedDevice>;

export const pairingRequested = defineEvent("remote.pairing.requested", PairingRequest);
export const pairingSettled = defineEvent(
  "remote.pairing.settled",
  z.object({ id: z.string(), answer: z.enum(["allow", "deny", "expired"]) }),
);
export const devicesChanged = defineEvent("remote.devices.changed", z.object({ count: z.number() }));
