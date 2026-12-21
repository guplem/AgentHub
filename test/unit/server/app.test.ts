import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../src/server/app.ts";
import { EventEnvelope } from "../../../src/shared/events.ts";

let home = "";
let app: RunningApp;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-app-"));
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" } });
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("the server listens on 127.0.0.1 and answers the ping", async () => {
  expect(app.url).toStartWith("http://127.0.0.1:");
  const response = await fetch(`${app.url}/api/system/ping`);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ app: "agenthub" });
});

test("a request for another host is refused", async () => {
  const response = await fetch(`${app.url}/api/system/ping`, { headers: { host: "evil.example" } });
  expect(response.status).toBe(403);
});

test("an unknown API path answers 404 in JSON", async () => {
  const response = await fetch(`${app.url}/api/nothing-here`);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "Not found" });
});

test("the event socket says hello first", async () => {
  const socket = new WebSocket(`${app.url.replace("http", "ws")}/api/events`);
  const first = await new Promise<string>((resolve, reject) => {
    socket.onmessage = (event) => {
      resolve(String(event.data));
    };
    socket.onerror = () => {
      reject(new Error("socket failed"));
    };
  });
  socket.close();
  expect(EventEnvelope.parse(JSON.parse(first)).type).toBe("stream.hello");
});
