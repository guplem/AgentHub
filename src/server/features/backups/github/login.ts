// The GitHub login (the device flow), from Eva: GitHub gives a short code, the person types it at
// github.com on any device, and Agent Hub gets a token.
import { githubScope } from "./config.ts";

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

// Why a login ended with no token.
export class LoginFailure extends Error {
  constructor(readonly reason: "offline" | "refused" | "expired" | "failed") {
    super(reason);
  }
}

export interface DeviceLoginOptions {
  readonly clientId: string;
  readonly fetch: Fetch;
  // Shows the code and the page where the person types it.
  readonly show: (code: string, link: string) => void;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => Date;
  readonly signal: AbortSignal;
}

// GitHub asks for 5 more seconds after each slow_down.
const slowDownStepSeconds = 5;
// The person can confirm the code on another device while this one loses the network for a moment.
const maxFailedPolls = 5;

// Waits until the person confirms the code, then gives the token.
export async function deviceLogin(options: DeviceLoginOptions): Promise<string> {
  const code = await post(options, "/login/device/code", { client_id: options.clientId, scope: githubScope });
  const deviceCode = code["device_code"];
  if (typeof deviceCode !== "string" || typeof code["user_code"] !== "string")
    throw new LoginFailure("failed");
  const link = code["verification_uri"];
  options.show(code["user_code"], safeLink(link));
  const deadline = options.now().getTime() + seconds(code["expires_in"], 900) * 1000;
  let interval = seconds(code["interval"], slowDownStepSeconds);
  let failedPolls = 0;
  for (;;) {
    await options.sleep(interval * 1000);
    if (options.signal.aborted) throw new LoginFailure("refused");
    let reply: Record<string, unknown>;
    try {
      reply = await post(options, "/login/oauth/access_token", {
        client_id: options.clientId,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      });
      failedPolls = 0;
    } catch (error) {
      failedPolls += 1;
      if (failedPolls >= maxFailedPolls) throw error;
      reply = { error: "authorization_pending" };
    }
    if (typeof reply["access_token"] === "string") return reply["access_token"];
    if (reply["error"] === "expired_token") throw new LoginFailure("expired");
    if (reply["error"] === "access_denied") throw new LoginFailure("refused");
    if (reply["error"] === "slow_down") interval = seconds(reply["interval"], interval + slowDownStepSeconds);
    else if (reply["error"] !== "authorization_pending") throw new LoginFailure("failed");
    // After the poll, so a confirmation in the last seconds still counts.
    if (options.now().getTime() >= deadline) throw new LoginFailure("expired");
  }
}

// The page opens this address, so it must be GitHub's.
function safeLink(link: unknown): string {
  const usual = "https://github.com/login/device";
  return typeof link === "string" && link.startsWith("https://github.com/") ? link : usual;
}

async function post(
  options: DeviceLoginOptions,
  path: string,
  fields: Record<string, string>,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await options.fetch(`https://github.com${path}`, {
      method: "POST",
      // Without this header, GitHub answers in form encoding.
      headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
      signal: AbortSignal.any([options.signal, AbortSignal.timeout(30_000)]),
    });
  } catch {
    throw new LoginFailure("offline");
  }
  const body: unknown = await response.json().catch(() => null);
  if (typeof body !== "object" || body === null) throw new LoginFailure("failed");
  return body as Record<string, unknown>;
}

function seconds(value: unknown, fallback: number): number {
  return typeof value === "number" && value > 0 ? value : fallback;
}
