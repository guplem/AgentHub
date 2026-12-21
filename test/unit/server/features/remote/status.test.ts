import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";

let home = "";
let app: RunningApp;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-status-"));
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_TAILSCALE: "fake" } });
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

const post = (path: string, body: unknown = {}): Promise<Response> =>
  fetch(`${app.url}${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

test("once ready, the tailnet name passes the Host guard, and a phone there must pair", async () => {
  const ready = (await (await post("/api/remote/fake", { stage: "ready" })).json()) as {
    step: string;
    address: string;
  };
  expect(ready.step).toBe("ready");
  const host = new URL(ready.address).host;
  const phone = await fetch(`${app.url}/api/system/ping`, {
    headers: { host, "x-forwarded-for": "100.64.0.2" },
  });
  expect(phone.status).toBe(401);
  const stranger = await fetch(`${app.url}/api/system/ping`, { headers: { host: "other.tail1234.ts.net" } });
  expect(stranger.status).toBe(403);
});
