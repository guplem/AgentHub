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
  // Whose Agent Hub it is, while several people share this one.
  profile: z.string().optional(),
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

// Where remote access stands, as a guided setup draws it. One step at a time:
// install Tailscale, start it, sign in, turn on HTTPS for the tailnet, then ready.
export const RemoteStep = z.enum(["install", "start", "sign_in", "https", "ready", "failed"]);
export type RemoteStep = z.infer<typeof RemoteStep>;

export const RemoteStatus = z.object({
  step: RemoteStep,
  // The address on every device of the tailnet, once ready.
  address: z.string().nullable(),
  // The address on this computer.
  localAddress: z.string(),
  // The page that the step needs: Tailscale's sign-in link, or the page that turns HTTPS on.
  link: z.string().nullable(),
  // The Tailscale account that each phone signs in with.
  account: z.string().nullable(),
  // What Tailscale said when a step failed, as a detail under a plain text.
  problem: z.string().nullable(),
  // A refused permission, with its own help. "operator": on Linux, Tailscale lets only its operator
  // change it. "account": elsewhere, another account of the computer holds Tailscale.
  hint: z.enum(["operator", "account"]).nullable(),
  // Agent Hub asks Tailscale for a sign-in link now.
  busy: z.boolean(),
  // Remote access worked before, and has been away for some minutes. A setup that was never finished
  // is not broken.
  broken: z.boolean(),
});
export type RemoteStatus = z.infer<typeof RemoteStatus>;

export const remoteStatusChanged = defineEvent("remote.status.changed", RemoteStatus);

// A notification on the person's devices. `url` is the page that a tap opens, such as a chat.
// A page of the app: one slash and a path, never `//host` or `/\host`, which leave the app.
const AppPath = z.string().regex(/^\/(?![/\\])/, "A page of the app, such as /agents/a1");

export const PushNotice = z.object({
  title: z.string(),
  body: z.string(),
  url: AppPath,
  // Notices with the same tag replace one another, such as the notices of one chat.
  tag: z.string().optional(),
});
export type PushNotice = z.infer<typeof PushNotice>;

const PushLanguage = z.enum(["en", "es", "ca"]);

// What a feature sends: the texts in each language, so each device reads its own.
export const PushMessage = z.object({
  url: AppPath,
  tag: z.string().optional(),
  texts: z.record(PushLanguage, z.object({ title: z.string(), body: z.string() })),
});
export type PushMessage = z.infer<typeof PushMessage>;

export const PushSubscriptionBody = z.object({
  endpoint: z.string().max(2000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(200) }),
  // The language of the page that subscribed: its notices come in it.
  language: PushLanguage,
});
export type PushSubscriptionBody = z.infer<typeof PushSubscriptionBody>;

export const PushEndpointBody = z.object({ endpoint: z.string().max(2000) });

export const PushInfo = z.object({ publicKey: z.string(), subscribed: z.boolean() });
export type PushInfo = z.infer<typeof PushInfo>;

// The page that a device with notifications has on its screen, with the person there, or null when it
// has none. It counts for `inViewMs`, and the device says it again before that. A tab and the installed
// app of one device share the endpoint, so each has a `tab` of its own.
export const InViewBody = z.object({
  endpoint: z.string().max(2000),
  tab: z.string().min(1).max(64),
  page: AppPath.max(1000).nullable(),
});
export type InViewBody = z.infer<typeof InViewBody>;
export const inViewMs = 60_000;
