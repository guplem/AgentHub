import { z } from "zod";
import {
  InViewBody,
  PushEndpointBody,
  PushNotice,
  PushSubscriptionBody,
  type PushInfo,
} from "../../../shared/remote.ts";
import { get, post, put, type Route } from "../../http/router.ts";
import { deviceIdOf } from "./pairing.ts";
import type { WebPush } from "./push.ts";
import { serviceWorkerScript } from "./service-worker.ts";
import { deviceToken, isLocalRequest } from "./trust.ts";

const TestBody = PushNotice.extend({ endpoint: z.string().max(2000) });

// The paired device that asks, or null for the computer itself.
function deviceOf(request: Request, profile: string): string | null {
  if (isLocalRequest(request)) return null;
  const token = deviceToken(request, profile);
  return token === null ? null : deviceIdOf(token);
}

export function pushRoutes(pushOf: () => WebPush, profile: string): Route[] {
  return [
    get(
      "/api/remote/sw.js",
      () =>
        new Response(serviceWorkerScript, {
          headers: {
            "content-type": "text/javascript; charset=utf-8",
            "cache-control": "no-cache",
            "service-worker-allowed": "/",
          },
        }),
    ),
    get("/api/remote/push", async ({ query }): Promise<PushInfo> => {
      const endpoint = query.get("endpoint");
      return {
        publicKey: await pushOf().publicKey(),
        subscribed: endpoint !== null && (await pushOf().isSubscribed(endpoint)),
      };
    }),
    put("/api/remote/push", PushSubscriptionBody, async ({ body, request }) => {
      await pushOf().subscribe(body, deviceOf(request, profile));
    }),
    post("/api/remote/push/remove", PushEndpointBody, async ({ body }) => {
      await pushOf().unsubscribe(body.endpoint);
    }),
    post("/api/remote/push/in-view", InViewBody, ({ body }) => {
      pushOf().inView(body);
    }),
    // A test notice to the device that asks, with texts in its own language.
    post("/api/remote/push/test", TestBody, async ({ body }) => {
      const { endpoint, ...notice } = body;
      await pushOf().test(notice, endpoint);
    }),
    // The worker names its own subscription, so each device reads its own notice.
    get(
      "/api/remote/notifications/latest",
      async ({ query }) =>
        (await pushOf().latest(query.get("endpoint") ?? "")) ?? new Response(null, { status: 204 }),
    ),
  ];
}
