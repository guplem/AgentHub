import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../src/server/app.ts";
import { get } from "../../../src/server/http/router.ts";
import { EventEnvelope, streamHello } from "../../../src/shared/events.ts";

let home = "";
let app: RunningApp;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-app-"));
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" } });
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("the server listens on 127.0.0.1 and answers the ping", async () => {
  expect(app.url).toStartWith("http://127.0.0.1:");
  const response = await fetch(`${app.url}/api/system/ping`);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ app: "agenthub", fakeEngine: true });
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

test("when a feature fails to start, the features that started are stopped", async () => {
  const events: string[] = [];
  const failure = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" },
    features: [
      { name: "a", start: () => void events.push("start a"), stop: () => void events.push("stop a") },
      {
        name: "b",
        start: () => {
          throw new Error("b broke");
        },
      },
    ],
  }).then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(Error);
  expect(events).toEqual(["start a", "stop a"]);
});

test("an allowed host passes until its last undo", async () => {
  const undoOne = app.services.allowHost("hub.example");
  const undoTwo = app.services.allowHost("hub.example");
  // Past the Host guard, a device on another host must still pair: 401, not 403.
  const ping = (): Promise<number> =>
    fetch(`${app.url}/api/system/ping`, { headers: { host: "hub.example" } }).then((r) => r.status);
  expect(await ping()).toBe(401);
  undoOne();
  undoOne();
  expect(await ping()).toBe(401);
  undoTwo();
  expect(await ping()).toBe(403);
});

test("fixed web files are served from their file", async () => {
  const file = join(home, "icon.png");
  await Bun.write(file, "png bytes");
  const withFiles = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" },
    webFiles: { "/assets/icons/icon-192.png": file },
  });
  const response = await fetch(`${withFiles.url}/assets/icons/icon-192.png`);
  await withFiles.stop();
  expect(await response.text()).toBe("png bytes");
});

test("the demo hook runs before start, and only for the demo", async () => {
  const events: string[] = [];
  const feature = {
    name: "seeded",
    demo: () => void events.push("demo"),
    start: () => void events.push("start"),
  };
  const env = { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" };
  await (await startApp({ env, features: [feature] })).stop();
  await (await startApp({ env, features: [feature], demo: true })).stop();
  expect(events).toEqual(["start", "demo", "start"]);
});

test("an access check guards every API route and the event socket", async () => {
  let open = false;
  let revoked = false;
  const guarded = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0" },
    features: [
      {
        name: "door",
        routes: () => [get("/api/door/ping", () => ({ ok: true }))],
        start: (services) => {
          services.checkAccess(() =>
            open
              ? { allowed: true, revoked: () => revoked }
              : { allowed: false, response: Response.json({ error: "Pair first" }, { status: 401 }) },
          );
        },
      },
    ],
  });
  try {
    expect((await fetch(`${guarded.url}/api/door/ping`)).status).toBe(401);
    expect((await fetch(`${guarded.url}/api/nothing`)).status).toBe(401);
    const refused = new WebSocket(`${guarded.url.replace("http", "ws")}/api/events`);
    await new Promise<void>((resolve) => {
      refused.onclose = () => {
        resolve();
      };
    });
    open = true;
    expect((await fetch(`${guarded.url}/api/door/ping`)).status).toBe(200);
    const socket = new WebSocket(`${guarded.url.replace("http", "ws")}/api/events`);
    const closed = new Promise<void>((resolve) => {
      socket.onclose = () => {
        resolve();
      };
    });
    await new Promise<void>((resolve) => {
      socket.onmessage = () => {
        resolve();
      };
    });
    revoked = true;
    guarded.services.bus.publish(streamHello, { epoch: "x", seq: 0 });
    await closed;
  } finally {
    await guarded.stop();
  }
});
