import { z } from "zod";
import {
  AnswerBody,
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
import { deviceCookie, deviceCookieHeader, deviceLabel, isLocalRequest, readCookie } from "./trust.ts";

// The routes that a device that is not paired yet may call: only to pair.
const openRoutes: readonly (readonly [string, RegExp])[] = [
  ["GET", /^\/api\/remote\/access$/],
  ["POST", /^\/api\/remote\/pairing$/],
  ["POST", /^\/api\/remote\/pairing\/[^/]+\/claim$/],
];

function trusted(request: Request, pairing: DevicePairing): boolean {
  if (isLocalRequest(request)) return true;
  const token = readCookie(request, deviceCookie);
  return token !== null && pairing.isValid(token);
}

// Lets in the computer itself and every paired device. Any other device reaches only the routes
// that pair it, and the page then shows the pairing screen.
export function trustCheck(pairing: DevicePairing): AccessCheck {
  return (request) => {
    if (isLocalRequest(request)) return { allowed: true };
    const token = readCookie(request, deviceCookie);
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

export function pairingRoutes(pairingOf: () => DevicePairing): Route[] {
  return [
    // Also renews the cookie of a paired device, so it lasts while the device keeps coming back.
    get("/api/remote/access", ({ request }) => {
      const info: AccessInfo = { local: isLocalRequest(request), trusted: trusted(request, pairingOf()) };
      const token = readCookie(request, deviceCookie);
      if (info.local || !info.trusted || token === null) return info;
      return Response.json(info, { headers: { "set-cookie": deviceCookieHeader(request, token) } });
    }),
    post("/api/remote/pairing", z.unknown(), ({ request }) =>
      json(pairingOf().start(deviceLabel(request.headers.get("user-agent"))), 201),
    ),
    post("/api/remote/pairing/:id/claim", ClaimBody, async ({ params, body, request }) => {
      const result = await pairingOf().claim(params.id, body.secret);
      const state: PairingState = { state: result.state };
      if (result.token === undefined) return state;
      return Response.json(state, { headers: { "set-cookie": deviceCookieHeader(request, result.token) } });
    }),
    get("/api/remote/pairing", (): PairingRequest[] => pairingOf().pending()),
    post("/api/remote/pairing/:id/answer", AnswerBody, ({ params, body }) => {
      if (!pairingOf().answer(params.id, body.answer))
        throw new HttpError(404, "This request has ended. Ask the device to try again.");
    }),
    get("/api/remote/devices", ({ request }): PairedDevice[] =>
      pairingOf().list(isLocalRequest(request) ? null : readCookie(request, deviceCookie)),
    ),
    del("/api/remote/devices/:id", async ({ params }) => {
      if (!(await pairingOf().remove(params.id))) throw new HttpError(404, "This device is not in the list.");
    }),
  ];
}
