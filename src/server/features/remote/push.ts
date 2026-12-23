// Notifications on the person's devices through Web Push, adapted from Eva (`guplem/eva`,
// `src/core/alerts/web-push.ts`). Each push is empty: it only wakes the service worker, which then
// reads the newest notification from Agent Hub with the device's cookie. An empty push needs no
// payload encryption, only the VAPID signature (RFC 8292). The key lives in the data home.
import { createPrivateKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { z } from "zod";
import {
  inViewMs,
  PushNotice,
  type InViewBody,
  type PushMessage,
  type PushSubscriptionBody,
} from "../../../shared/remote.ts";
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
      language: z.enum(["en", "es", "ca"]),
      // The newest notice for this device, which its worker reads when a push wakes it. Kept on
      // disk, because a push may wait a day for a phone that sleeps.
      notice: PushNotice.nullable(),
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
const maxPages = 200;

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
  // The pages that are on a screen now, by tab.
  private readonly pages = new Map<string, { endpoint: string; page: string; until: number }>();

  constructor(
    private readonly store: JsonStore<StoredPush>,
    private readonly now: () => Date,
    private readonly send: PushSender = fetchSender,
  ) {}

  // A page that is on the screen of a device says which one it is, again and again.
  inView({ endpoint, tab, page }: InViewBody): void {
    const now = this.now().getTime();
    for (const [key, each] of this.pages) if (each.until <= now) this.pages.delete(key);
    const key = `${tab}\0${endpoint}`;
    this.pages.delete(key);
    if (page !== null && this.pages.size < maxPages)
      this.pages.set(key, { endpoint, page, until: now + inViewMs });
  }

  private shows(endpoint: string, page: string): boolean {
    const now = this.now().getTime();
    return [...this.pages.values()].some(
      (each) => each.endpoint === endpoint && each.page === page && each.until > now,
    );
  }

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
        language: body.language,
        notice: null,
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

  // The newest notice of one device, for its worker that a push woke.
  async latest(endpoint: string): Promise<PushNotice | null> {
    return (await this.store.read()).subscriptions.find((each) => each.endpoint === endpoint)?.notice ?? null;
  }

  // Shows a message on every subscribed device, each in its own language, but on one that has the
  // page of the message on its screen. Never throws: a notice
  // must not break the feature that sends it.
  async notify(message: PushMessage): Promise<void> {
    await this.deliver((target) => {
      if (this.shows(target.endpoint, message.url)) return null;
      const text = message.texts[target.language];
      return { ...text, url: message.url, ...(message.tag === undefined ? {} : { tag: message.tag }) };
    });
  }

  // A test notice, to the one device that asked, in the words it sent. It throws when the push
  // service did not take it, so that the page never promises a notice that does not come.
  async test(notice: PushNotice, endpoint: string): Promise<void> {
    const sent = await this.deliver((target) => (target.endpoint === endpoint ? notice : null));
    if (sent === 0) throw new HttpError(502, "The push service did not take the notice.");
  }

  // Gives how many push services took the notice.
  private async deliver(
    noticeFor: (target: StoredPush["subscriptions"][number]) => PushNotice | null,
  ): Promise<number> {
    let sent = 0;
    try {
      const saved = await this.store.update((current) => ({
        ...current,
        subscriptions: current.subscriptions.map((each) => {
          const notice = noticeFor(each);
          return notice === null ? each : { ...each, notice };
        }),
      }));
      const targets = saved.subscriptions.filter((each) => noticeFor(each) !== null);
      if (targets.length === 0) return sent;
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
          if (status >= 200 && status < 300) sent += 1;
          // 404 and 410: the browser ended the subscription. 401 and 403: it was made with a key
          // that this computer no longer has, so it can never work again.
          if ([401, 403, 404, 410].includes(status)) ended.add(target.endpoint);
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
    return sent;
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
