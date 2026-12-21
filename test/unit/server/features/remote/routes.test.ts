import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { PairingStarted } from "../../../../../src/shared/remote.ts";

let home = "";
let app: RunningApp;
const tailnet = "hub.tail1234.ts.net";

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-remote-"));
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" } });
  app.services.allowHost(tailnet);
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

// A request as `tailscale serve` forwards it from a phone.
const remote = (path: string, init: RequestInit & { cookie?: string } = {}): Promise<Response> =>
  fetch(`${app.url}${path}`, {
    ...init,
    headers: {
      host: tailnet,
      "x-forwarded-for": "100.64.0.2",
      "x-forwarded-proto": "https",
      "user-agent": "Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile Safari/537.36",
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      ...(init.cookie === undefined ? {} : { cookie: init.cookie }),
    },
  });
const local = (path: string, init: RequestInit = {}): Promise<Response> =>
  fetch(`${app.url}${path}`, { ...init, headers: { "content-type": "application/json" } });

async function pairPhone(): Promise<string> {
  const started = PairingStarted.parse(
    await (await remote("/api/remote/pairing", { method: "POST" })).json(),
  );
  const allowed = await local("/api/remote/pairing/allow", {
    method: "POST",
    body: JSON.stringify({ code: started.code }),
  });
  expect(allowed.status).toBe(204);
  const claimed = await remote(`/api/remote/pairing/${started.id}/claim`, {
    method: "POST",
    body: JSON.stringify({ secret: started.secret }),
  });
  expect(await claimed.json()).toEqual({ state: "allowed" });
  const cookie = claimed.headers.get("set-cookie") ?? "";
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  return cookie.split(";")[0] ?? "";
}

test("the computer itself needs no pairing", async () => {
  expect((await local("/api/system/ping")).status).toBe(200);
  expect(await (await local("/api/remote/access")).json()).toEqual({ local: true, trusted: true });
});

test("a device through Tailscale with no cookie must pair, for every route and the socket", async () => {
  const refused = await remote("/api/system/ping");
  expect(refused.status).toBe(401);
  expect(await refused.json()).toMatchObject({ code: "pairing_required" });
  expect((await remote("/api/remote/devices")).status).toBe(401);
  expect((await remote("/api/remote/pairing")).status).toBe(401);
  expect((await remote("/api/remote/devices/x", { method: "DELETE" })).status).toBe(401);
  expect(
    (await remote("/api/remote/pairing/allow", { method: "POST", body: '{"code":"ABCD"}' })).status,
  ).toBe(401);
  expect((await remote("/api/remote/pairing/x/deny", { method: "POST" })).status).toBe(401);
  expect((await remote("/api/events")).status).toBe(401);
  expect(await (await remote("/api/remote/access")).json()).toEqual({ local: false, trusted: false });
});

test("a forged local host with a proxy header is still remote", async () => {
  const response = await fetch(`${app.url}/api/system/ping`, {
    headers: { "x-forwarded-for": "100.64.0.9" },
  });
  expect(response.status).toBe(401);
});

test("an untrusted device cannot approve itself", async () => {
  const started = PairingStarted.parse(
    await (await remote("/api/remote/pairing", { method: "POST" })).json(),
  );
  const answer = await remote("/api/remote/pairing/allow", {
    method: "POST",
    body: JSON.stringify({ code: started.code }),
  });
  expect(answer.status).toBe(401);
  const pending = (await (await local("/api/remote/pairing")).json()) as { id: string; label: string }[];
  expect(pending.find((entry) => entry.id === started.id)?.label).toBe("Android, Chrome");
  const listed = (await (await local("/api/remote/pairing")).json()) as object[];
  expect(JSON.stringify(listed)).not.toContain(started.code);
  expect((await local("/api/remote/pairing/allow", { method: "POST", body: '{"code":"ZZZZ"}' })).status).toBe(
    404,
  );
  await local(`/api/remote/pairing/${started.id}/deny`, { method: "POST" });
  const claimed = await remote(`/api/remote/pairing/${started.id}/claim`, {
    method: "POST",
    body: JSON.stringify({ secret: started.secret }),
  });
  expect(await claimed.json()).toEqual({ state: "denied" });
  expect(claimed.headers.get("set-cookie")).toBeNull();
});

test("a paired device reaches the API, renews its cookie, and loses access once removed", async () => {
  const cookie = await pairPhone();
  expect((await remote("/api/system/ping", { cookie })).status).toBe(200);
  const access = await remote("/api/remote/access", { cookie });
  expect(await access.json()).toEqual({ local: false, trusted: true });
  expect(access.headers.get("set-cookie")).toContain("Max-Age=");
  const devices = (await (await remote("/api/remote/devices", { cookie })).json()) as {
    id: string;
    current: boolean;
  }[];
  const mine = devices.find((device) => device.current);
  expect(mine).toBeDefined();
  expect((await local(`/api/remote/devices/${mine?.id ?? ""}`, { method: "DELETE" })).status).toBe(204);
  expect((await remote("/api/system/ping", { cookie })).status).toBe(401);
  expect((await remote("/api/system/ping", { cookie: "agenthub_device=made-up" })).status).toBe(401);
});

test("removing a device closes its open event socket at once", async () => {
  const cookie = await pairPhone();
  const socket = new WebSocket(`${app.url.replace("http", "ws")}/api/events`, {
    headers: { host: tailnet, "x-forwarded-for": "100.64.0.2", cookie },
  } as unknown as string[]);
  const closed = new Promise<number>((resolve) => {
    socket.onclose = (event) => {
      resolve(event.code);
    };
  });
  await new Promise<void>((resolve) => {
    socket.onmessage = () => {
      resolve();
    };
  });
  const devices = (await (await remote("/api/remote/devices", { cookie })).json()) as {
    id: string;
    current: boolean;
  }[];
  await local(`/api/remote/devices/${devices.find((device) => device.current)?.id ?? ""}`, {
    method: "DELETE",
  });
  expect(await closed).toBe(4401);
});

test("a device cannot dodge the one-request rule with its own forwarded address", async () => {
  const start = (forged: string): Promise<Response> =>
    fetch(`${app.url}/api/remote/pairing`, {
      method: "POST",
      headers: { host: tailnet, "x-forwarded-for": `${forged}, 100.64.0.7` },
    });
  await start("1.1.1.1");
  await start("2.2.2.2");
  const pending = (await (await local("/api/remote/pairing")).json()) as { id: string }[];
  expect(pending).toHaveLength(1);
  await local(`/api/remote/pairing/${pending[0]?.id ?? ""}/deny`, { method: "POST" });
});

test("the status says where remote access stands, and the fake moves on only in the demo", async () => {
  const status = (await (await local("/api/remote/status")).json()) as { localAddress: string };
  expect(status.localAddress).toStartWith("http://localhost:");
  expect((await local("/api/remote/fake", { method: "POST", body: "{}" })).status).toBe(404);
  expect((await remote("/api/remote/status")).status).toBe(401);
});
