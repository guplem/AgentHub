// What this device can do as an installed app: which install steps fit it, and whether it can
// get notifications now.

export type Platform = "iphone" | "android" | "other";

// `touchPoints` is `navigator.maxTouchPoints`: an iPad asks for the desktop site and names itself a
// Mac, but a Mac has no touch screen.
export function platformOf(userAgent: string, touchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "iphone";
  if (userAgent.includes("Macintosh") && touchPoints > 1) return "iphone";
  if (userAgent.includes("Android")) return "android";
  return "other";
}

export type PushSupport = "ready" | "needs-install" | "unsupported";

// On iPhone, notifications work only in the app added to the home screen.
export function pushSupport(input: {
  readonly platform: Platform;
  readonly standalone: boolean;
  readonly hasPushManager: boolean;
  readonly secure: boolean;
}): PushSupport {
  if (input.platform === "iphone" && !input.standalone) return "needs-install";
  if (!input.secure || !input.hasPushManager) return "unsupported";
  return "ready";
}

// The key that `pushManager.subscribe` takes, from its base64url text.
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const text = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(text.length));
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index);
  return bytes;
}
