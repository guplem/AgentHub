// Which requests come from the computer itself, and the cookie of a paired device.
import { mainProfile } from "../../../shared/profiles.ts";

// Over HTTPS the cookie takes the `__Host-` prefix, so another program served on the same
// Tailscale name, on another port, cannot set it. Plain HTTP (only the demo and tests) cannot use it.
export const deviceCookie = "agenthub_device";

// A browser shares its cookies between the ports of one name, and each profile has its own port. So
// each profile after the first has a cookie of its own, or a phone could not use two of them.
export function deviceCookieName(profile: string = mainProfile): string {
  return profile === mainProfile ? deviceCookie : `${deviceCookie}_${profile}`;
}

const secured = (name: string): string => `__Host-${name}`;

// Browsers keep a cookie at most 400 days; each visit of a paired device renews it.
export const deviceCookieMaxAgeSeconds = 400 * 24 * 60 * 60;

const localHostNames = new Set(["127.0.0.1", "localhost", "[::1]"]);

// `tailscale serve` adds these. A program on this computer can add them too, but they only make
// a request look remote, which grants nothing.
const proxyHeaders = [
  "x-forwarded-for",
  "x-forwarded-proto",
  "x-forwarded-host",
  "forwarded",
  "tailscale-user-login",
];

function hostName(host: string): string {
  const lower = host.toLowerCase();
  if (lower.startsWith("[")) return lower.slice(0, lower.indexOf("]") + 1);
  const colon = lower.lastIndexOf(":");
  return colon === -1 ? lower : lower.slice(0, colon);
}

// A request of a person at the computer: it needs no pairing. The Host/Origin guard has already
// refused every host that is not ours.
export function isLocalRequest(request: Request): boolean {
  const host = request.headers.get("host");
  if (host === null || !localHostNames.has(hostName(host))) return false;
  return proxyHeaders.every((name) => request.headers.get(name) === null);
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (header === null) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key !== name) continue;
    try {
      return decodeURIComponent(rest.join("="));
    } catch {
      return null;
    }
  }
  return null;
}

// The token of a paired device, from its cookie.
export function deviceToken(request: Request, profile?: string): string | null {
  const name = deviceCookieName(profile);
  return readCookie(request, secured(name)) ?? readCookie(request, name);
}

// Secure for every request that came through HTTPS, which is every request through Tailscale.
export function deviceCookieHeader(
  request: Request,
  token: string,
  profile?: string,
  maxAgeSeconds = deviceCookieMaxAgeSeconds,
): string {
  const secure = request.headers.get("x-forwarded-proto") === "https" || !isLocalHost(request);
  const name = deviceCookieName(profile);
  return [
    `${secure ? secured(name) : name}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${String(maxAgeSeconds)}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

function isLocalHost(request: Request): boolean {
  const host = request.headers.get("host");
  return host !== null && localHostNames.has(hostName(host));
}

const systems: readonly (readonly [RegExp, string])[] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

const browsers: readonly (readonly [RegExp, string])[] = [
  [/Edg\//, "Edge"],
  [/CriOS|Chrome\//, "Chrome"],
  [/FxiOS|Firefox\//, "Firefox"],
  [/Safari\//, "Safari"],
];

// A short name that a person recognises in the list of devices, such as "iPhone, Safari".
export function deviceLabel(userAgent: string | null): string {
  if (userAgent === null) return "Device";
  const system = systems.find(([pattern]) => pattern.test(userAgent))?.[1];
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const parts = [system, browser].filter((part) => part !== undefined);
  return parts.length === 0 ? "Device" : parts.join(", ");
}
