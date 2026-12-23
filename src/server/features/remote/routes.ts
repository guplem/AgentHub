import { z } from "zod";
import {
  AllowBody,
  ClaimBody,
  pairingRequiredCode,
  type AccessInfo,
  type PairedDevice,
  type PairingRequest,
  type PairingState,
} from "../../../shared/remote.ts";
import type { AccessCheck } from "../../http/access.ts";
import { del, get, HttpError, json, post, type Route } from "../../http/router.ts";
import type { DevicePairing } from "./pairing.ts";
import { deviceCookieHeader, deviceLabel, deviceToken, isLocalRequest } from "./trust.ts";

// The routes that a device that is not paired yet may call: only to pair.
const openRoutes: readonly (readonly [string, RegExp])[] = [
  ["GET", /^\/api\/remote\/access$/],
  ["POST", /^\/api\/remote\/pairing$/],
  ["POST", /^\/api\/remote\/pairing\/[^/]+\/claim$/],
];

// The device behind a request, as `tailscale serve` names it.
function sourceOf(request: Request): string {
  // The last entry is the one the proxy wrote; a device can put anything before it.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded ?? request.headers.get("tailscale-user-login") ?? "unknown";
}

// The profile that a device pairs with.
export interface PairingProfile {
  readonly id: string;
  // Its name, while several people share this Agent Hub.
  readonly name: () => Promise<string | null>;
}

function trusted(request: Request, pairing: DevicePairing, profile: string): boolean {
  if (isLocalRequest(request)) return true;
  const token = deviceToken(request, profile);
  return token !== null && pairing.isValid(token);
}

// Lets in the computer itself and every paired device. Any other device reaches only the routes
// that pair it, and the page then shows the pairing screen.
export function trustCheck(pairing: DevicePairing, profile?: string): AccessCheck {
  return (request) => {
    if (isLocalRequest(request)) return { allowed: true };
    const token = deviceToken(request, profile);
    if (token !== null && pairing.isValid(token))
      return { allowed: true, revoked: () => !pairing.isValid(token) };
    const path = new URL(request.url).pathname;
    if (openRoutes.some(([method, pattern]) => method === request.method && pattern.test(path)))
      return { allowed: true };
    return {
      allowed: false,
      response: json({ error: "This device is not paired yet.", code: pairingRequiredCode }, 401),
    };
  };
}

export function pairingRoutes(pairingOf: () => DevicePairing, profile: PairingProfile): Route[] {
  return [
    // Also renews the cookie of a paired device, so it lasts while the device keeps coming back.
    get("/api/remote/access", async ({ request }) => {
      const name = await profile.name();
      const info: AccessInfo = {
        local: isLocalRequest(request),
        trusted: trusted(request, pairingOf(), profile.id),
        ...(name === null ? {} : { profile: name }),
      };
      const token = deviceToken(request, profile.id);
      if (info.local || !info.trusted || token === null) return info;
      return Response.json(info, {
        headers: { "set-cookie": deviceCookieHeader(request, token, profile.id) },
      });
    }),
    post("/api/remote/pairing", z.unknown(), ({ request }) =>
      json(pairingOf().start(deviceLabel(request.headers.get("user-agent")), sourceOf(request)), 201),
    ),
    post("/api/remote/pairing/:id/claim", ClaimBody, async ({ params, body, request }) => {
      const result = await pairingOf().claim(params.id, body.secret);
      const state: PairingState = { state: result.state };
      if (result.token === undefined) return state;
      return Response.json(state, {
        headers: { "set-cookie": deviceCookieHeader(request, result.token, profile.id) },
      });
    }),
    get("/api/remote/pairing", (): PairingRequest[] => pairingOf().pending()),
    post("/api/remote/pairing/allow", AllowBody, ({ body }) => {
      if (!pairingOf().allowByCode(body.code)) throw new HttpError(404, "No waiting device shows this code.");
    }),
    post("/api/remote/pairing/:id/deny", z.unknown(), ({ params }) => {
      if (!pairingOf().answer(params.id, "deny")) throw new HttpError(404, "This request has ended.");
    }),
    get("/api/remote/devices", ({ request }): PairedDevice[] =>
      pairingOf().list(isLocalRequest(request) ? null : deviceToken(request, profile.id)),
    ),
    del("/api/remote/devices/:id", async ({ params }) => {
      if (!(await pairingOf().remove(params.id))) throw new HttpError(404, "This device is not in the list.");
    }),
  ];
}
