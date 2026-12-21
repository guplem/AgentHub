// Notifications on the person's devices through Web Push, adapted from Eva (`guplem/eva`,
// `src/core/alerts/web-push.ts`). Each push is empty: it only wakes the service worker, which then
// reads the newest notification from Agent Hub with the device's cookie. An empty push needs no
// payload encryption, only the VAPID signature (RFC 8292). The key lives in the data home.
import { createPrivateKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { z } from "zod";
import type { PushNotice, PushSubscriptionBody } from "../../../shared/remote.ts";
import { HttpError } from "../../http/router.ts";
import type { JsonStore } from "../../state/store.ts";

export const StoredPush = z.object({
  // The VAPID private key, PKCS#8 DER in base64. Made on first use.
  privateKey: z.string().nullable(),
  subscriptions: z.array(
    z.object({
      endpoint: z.string(),
      p256dh: z.string(),
      auth: z.string(),
      // The paired device that subscribed, so its removal ends the subscription. Null: the computer.
      deviceId: z.string().nullable(),
      createdAt: z.string(),
    }),
  ),
});
export type StoredPush = z.infer<typeof StoredPush>;

export interface PushRequest {
  readonly endpoint: string;
  readonly headers: Readonly<Record<string, string>>;
}

// Sends one push and gives the HTTP status. A test passes its own.
export type PushSender = (request: PushRequest) => Promise<number>;

// The push services of the browsers. Agent Hub sends only to these, so a page can never make it
// call another address.
const pushHosts = ["fcm.googleapis.com", "push.apple.com", "push.services.mozilla.com", "notify.windows.com"];
const ttlSeconds = 86_400;
const vapidSubject = "https://github.com/guplem/agenthub";
const maxDevices = 20;
const keptNotices = 20;

export const fetchSender: PushSender = async (request) => {
  const response = await fetch(request.endpoint, {
    method: "POST",
    headers: request.headers,
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  return response.status;
};

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      url.port === "" &&
      url.username === "" &&
      pushHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

const base64url = (data: Buffer | string): string => Buffer.from(data).toString("base64url");

export class WebPush {
  private readonly notices: (PushNotice & { readonly at: string })[] = [];

  constructor(
    private readonly store: JsonStore<StoredPush>,
    private readonly now: () => Date,
    private readonly send: PushSender = fetchSender,
  ) {}

  // The public key that a browser needs to subscribe: the uncompressed point, base64url.
  async publicKey(): Promise<string> {
    return publicKeyOf(await this.privateKey());
  }

  async isSubscribed(endpoint: string): Promise<boolean> {
    return (await this.store.read()).subscriptions.some((each) => each.endpoint === endpoint);
  }

  async subscribe(body: PushSubscriptionBody, deviceId: string | null): Promise<void> {
    if (!isPushEndpoint(body.endpoint))
      throw new HttpError(400, "This is not the address of a browser's push service.");
    await this.store.update((current) => {
      const others = current.subscriptions.filter((each) => each.endpoint !== body.endpoint);
      if (others.length >= maxDevices)
        throw new HttpError(409, `Notifications reach ${String(maxDevices)} devices at most.`);
      const entry = {
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        deviceId,
        createdAt: this.now().toISOString(),
      };
      return { ...current, subscriptions: [...others, entry] };
    });
  }

  async unsubscribe(endpoint: string): Promise<void> {
    await this.store.update((current) => ({
      ...current,
      subscriptions: current.subscriptions.filter((each) => each.endpoint !== endpoint),
    }));
  }

  // Ends the subscriptions of paired devices that are gone. The computer's stay.
  async keepDevices(ids: ReadonlySet<string>): Promise<void> {
    await this.store.update((current) => ({
      ...current,
      subscriptions: current.subscriptions.filter((each) => each.deviceId === null || ids.has(each.deviceId)),
    }));
  }

  // The newest notice, for the service worker that a push woke.
  latest(): PushNotice | null {
    const newest = this.notices.at(-1);
    if (newest === undefined) return null;
    const { at: _at, ...notice } = newest;
    return notice;
  }

  // Shows a notice on every subscribed device, or only on `endpoint`. Never throws: a notice must
  // not break the feature that sends it.
  async notify(notice: PushNotice, endpoint: string | null = null): Promise<void> {
    this.notices.push({ ...notice, at: this.now().toISOString() });
    if (this.notices.length > keptNotices) this.notices.shift();
    try {
      const all = (await this.store.read()).subscriptions;
      const targets = all.filter((each) => endpoint === null || each.endpoint === endpoint);
      if (targets.length === 0) return;
      const key = await this.privateKey();
      const publicKey = publicKeyOf(key);
      const ended = new Set<string>();
      await Promise.all(
        targets.map(async (target) => {
          const status = await this.send({
            endpoint: target.endpoint,
            headers: {
              TTL: String(ttlSeconds),
              Urgency: "high",
              Authorization: `vapid t=${this.vapidToken(target.endpoint, key)}, k=${publicKey}`,
              "Content-Length": "0",
            },
          }).catch(() => 0);
          // 404 and 410: the browser ended the subscription.
          if (status === 404 || status === 410) ended.add(target.endpoint);
        }),
      );
      if (ended.size > 0)
        await this.store.update((current) => ({
          ...current,
          subscriptions: current.subscriptions.filter((each) => !ended.has(each.endpoint)),
        }));
    } catch {
      // The notice stays readable; the next one tries again.
    }
  }

  private vapidToken(endpoint: string, key: KeyObject): string {
    const header = base64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
    const claims = base64url(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        // RFC 8292 allows at most 24 hours.
        exp: Math.floor(this.now().getTime() / 1000) + 12 * 3600,
        sub: vapidSubject,
      }),
    );
    const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
    return `${header}.${claims}.${base64url(signature)}`;
  }

  private async privateKey(): Promise<KeyObject> {
    const saved = await this.store.update((current) => {
      if (current.privateKey !== null) return current;
      const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
      return {
        ...current,
        privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      };
    });
    return createPrivateKey({
      key: Buffer.from(saved.privateKey ?? "", "base64"),
      format: "der",
      type: "pkcs8",
    });
  }
}

function publicKeyOf(key: KeyObject): string {
  const jwk = key.export({ format: "jwk" });
  return base64url(
    Buffer.concat([
      Buffer.from([4]),
      Buffer.from(jwk.x ?? "", "base64url"),
      Buffer.from(jwk.y ?? "", "base64url"),
    ]),
  );
}
