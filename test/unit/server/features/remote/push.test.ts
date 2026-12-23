import { afterEach, beforeEach, expect, test } from "bun:test";
import { createPublicKey, verify } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isPushEndpoint,
  StoredPush,
  WebPush,
  type PushRequest,
} from "../../../../../src/server/features/remote/push.ts";
import { HttpError } from "../../../../../src/server/http/router.ts";
import { jsonStore } from "../../../../../src/server/state/store.ts";

let folder = "";
const sent: PushRequest[] = [];
let answer = 201;
const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
const keys = { p256dh: "BPk", auth: "au" };
const texts = {
  en: { title: "Recipes", body: "The chat finished." },
  es: { title: "Recetas", body: "El chat ha terminado." },
  ca: { title: "Receptes", body: "El xat ha acabat." },
};
const message = { url: "/agents/a1", texts };

const open = (): WebPush =>
  new WebPush(
    jsonStore(join(folder, "remote.push.json"), StoredPush, () => ({ privateKey: null, subscriptions: [] })),
    () => new Date("2026-12-21T10:00:00Z"),
    (request) => {
      sent.push(request);
      return Promise.resolve(answer);
    },
  );

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "agenthub-push-"));
  sent.length = 0;
  answer = 201;
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

test("only the push services of the browsers are accepted", () => {
  expect(isPushEndpoint(endpoint)).toBe(true);
  expect(isPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
  expect(isPushEndpoint("https://wns2-db5p.notify.windows.com/w/?token=x")).toBe(true);
  expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
  expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
  expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false);
  expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
  expect(isPushEndpoint("not a url")).toBe(false);
});

test("a subscribed device gets an empty push signed with the VAPID key kept in the data home", async () => {
  const push = open();
  await push.subscribe({ endpoint, keys, language: "es" as const }, null);
  expect(await push.isSubscribed(endpoint)).toBe(true);
  await push.notify(message);
  expect(sent).toHaveLength(1);
  const headers = sent[0]?.headers ?? {};
  expect(headers["Content-Length"]).toBe("0");
  const [, token = "", key = ""] = /^vapid t=([^,]+), k=(.+)$/.exec(headers["Authorization"] ?? "") ?? [];
  expect(key).toBe(await push.publicKey());
  const [header = "", claims = "", signature = ""] = token.split(".");
  expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toMatchObject({
    aud: "https://fcm.googleapis.com",
  });
  const raw = Buffer.from(key, "base64url");
  const publicKey = createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: raw.subarray(1, 33).toString("base64url"),
      y: raw.subarray(33).toString("base64url"),
    },
    format: "jwk",
  });
  const valid = verify(
    "sha256",
    Buffer.from(`${header}.${claims}`),
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    Buffer.from(signature, "base64url"),
  );
  expect(valid).toBe(true);
  expect(await push.latest(endpoint)).toEqual({
    title: "Recetas",
    body: "El chat ha terminado.",
    url: "/agents/a1",
  });
  expect(await open().latest(endpoint)).not.toBeNull();
  expect(await push.latest("https://fcm.googleapis.com/fcm/send/unknown")).toBeNull();
  expect(await open().publicKey()).toBe(key);
  expect(await readFile(join(folder, "remote.push.json"), "utf8")).toContain("privateKey");
});

test("an address that is not a push service is refused", async () => {
  const failure = await open()
    .subscribe({ endpoint: "https://evil.example/x", keys, language: "en" as const }, null)
    .then(
      () => null,
      (error: unknown) => error,
    );
  expect(failure).toBeInstanceOf(Error);
});

test("a subscription that the browser ended is dropped", async () => {
  const push = open();
  await push.subscribe({ endpoint, keys, language: "es" as const }, null);
  answer = 410;
  await push.notify(message);
  expect(await push.isSubscribed(endpoint)).toBe(false);
  await push.subscribe({ endpoint, keys, language: "es" as const }, null);
  answer = 403;
  await push.notify(message);
  expect(await push.isSubscribed(endpoint)).toBe(false);
});

test("a removed device gets no more notices, the computer keeps them", async () => {
  const push = open();
  await push.subscribe({ endpoint, keys, language: "es" as const }, "phone1");
  await push.subscribe(
    { endpoint: "https://fcm.googleapis.com/fcm/send/pc", keys, language: "en" as const },
    null,
  );
  await push.keepDevices(new Set());
  expect(await push.isSubscribed(endpoint)).toBe(false);
  expect(await push.isSubscribed("https://fcm.googleapis.com/fcm/send/pc")).toBe(true);
});

test("a test goes only to the device that asked, and a failing sender breaks nothing", async () => {
  const push = open();
  await push.subscribe({ endpoint, keys, language: "es" as const }, null);
  await push.subscribe(
    { endpoint: "https://fcm.googleapis.com/fcm/send/other", keys, language: "en" as const },
    null,
  );
  await push.test({ title: "t", body: "b", url: "/" }, endpoint);
  expect(sent.map((request) => request.endpoint)).toEqual([endpoint]);
  expect(await push.latest("https://fcm.googleapis.com/fcm/send/other")).toBeNull();
  const broken = new WebPush(
    jsonStore(join(folder, "remote.push.json"), StoredPush, () => ({ privateKey: null, subscriptions: [] })),
    () => new Date(),
    () => Promise.reject(new Error("offline")),
  );
  await broken.notify(message);
  const failed: unknown = await broken
    .test({ title: "t", body: "b", url: "/" }, endpoint)
    .catch((error: unknown) => error);
  expect(failed instanceof HttpError && failed.status).toBe(502);
  expect(await broken.isSubscribed(endpoint)).toBe(true);
});

test("a device that shows the page gets no notification about it, and the others do", async () => {
  let now = new Date("2026-12-21T10:00:00Z");
  const store = jsonStore(join(folder, "remote.push.json"), StoredPush, () => ({
    privateKey: null,
    subscriptions: [],
  }));
  const push = new WebPush(
    store,
    () => now,
    (request) => {
      sent.push(request);
      return Promise.resolve(201);
    },
  );
  const phone = "https://web.push.apple.com/phone";
  for (const each of [endpoint, phone])
    await push.subscribe({ endpoint: each, keys, language: "en" as const }, null);
  const goesTo = async (): Promise<string[]> => {
    sent.length = 0;
    await push.notify(message);
    return sent.map((request) => request.endpoint);
  };
  push.inView({ endpoint: endpoint, tab: "app", page: message.url });
  expect(await goesTo()).toEqual([phone]);
  expect(await push.latest(endpoint)).toBeNull();
  // Another page of Agent Hub does not count, nor one that the screen no longer shows.
  push.inView({ endpoint: endpoint, tab: "app", page: "/settings" });
  expect(await goesTo()).toEqual([endpoint, phone]);
  push.inView({ endpoint: endpoint, tab: "app", page: message.url });
  push.inView({ endpoint: endpoint, tab: "app", page: null });
  expect(await goesTo()).toEqual([endpoint, phone]);
  // The same device shows the page in one tab, and another page in the other.
  push.inView({ endpoint, tab: "app", page: message.url });
  push.inView({ endpoint, tab: "browser", page: "/settings" });
  push.inView({ endpoint, tab: "browser", page: null });
  expect(await goesTo()).toEqual([phone]);
  // A device that went away with no word.
  push.inView({ endpoint: endpoint, tab: "app", page: message.url });
  now = new Date("2026-12-21T10:01:01Z");
  expect(await goesTo()).toEqual([endpoint, phone]);
});
