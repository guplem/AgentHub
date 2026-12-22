import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { EngineInfo, EngineList, LoginStep, ValidateResult } from "../../../../../src/shared/engine-setup.ts";
import type { EventEnvelope } from "../../../../../src/shared/events.ts";

let home = "";
let app: RunningApp;
const events: EventEnvelope[] = [];

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-engines-"));
  app = await startApp({ env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" } });
  app.services.bus.subscribe((envelope) => events.push(envelope));
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${app.url}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function until(check: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await Bun.sleep(5);
  }
  throw new Error("timed out");
}

const info = async (name: string): Promise<EngineInfo> =>
  EngineInfo.parse(await (await call("GET", `/api/engines/${name}`)).json());

test("the list holds the four engines, ready, and no default yet", async () => {
  const list = EngineList.parse(await (await call("GET", "/api/engines")).json());
  expect(list.engines.map((engine) => engine.name)).toEqual(["claude-code", "codex", "antigravity", "pi"]);
  expect(list.engines.every((engine) => engine.available && engine.status.loggedIn)).toBe(true);
  expect(list.default).toBeNull();
});

test("an unknown engine is not found", async () => {
  expect((await call("GET", "/api/engines/magic")).status).toBe(404);
});

test("install runs in the background and tells the page each phase", async () => {
  await call("POST", "/api/engines/pi/fake-reset", { installed: false, loggedIn: false });
  expect((await info("pi")).status.installed).toBe(false);
  const started = await call("POST", "/api/engines/pi/install");
  expect(started.status).toBe(200);
  await until(async () => (await info("pi")).install.phase === "done");
  expect((await info("pi")).status.installed).toBe(true);
  const phases = events
    .filter((envelope) => envelope.type === "engines.changed")
    .map((envelope) => EngineInfo.parse(envelope.data))
    .filter((engine) => engine.name === "pi")
    .map((engine) => engine.install.phase);
  expect(phases).toContain("downloading");
  expect(phases.at(-1)).toBe("done");
});

test("a failed install says what went wrong", async () => {
  await call("POST", "/api/engines/codex/fake-reset", {
    installed: false,
    loggedIn: false,
    installFails: true,
  });
  await call("POST", "/api/engines/codex/install");
  await until(async () => (await info("codex")).install.phase === "failed");
  expect((await info("codex")).install).toMatchObject({ phase: "failed", problem: "network" });
});

test("a guided login: start, a wrong code, the right code, done", async () => {
  await call("POST", "/api/engines/claude-code/fake-reset", { installed: true, loggedIn: false });
  await call("POST", "/api/engines/claude-code/login");
  await until(async () => (await info("claude-code")).login.step === "choose");
  await call("POST", "/api/engines/claude-code/login/advance", { kind: "choose", option: "subscription" });
  await until(async () => (await info("claude-code")).login.step === "open-url");
  const wrong = LoginStep.parse(
    await (
      await call("POST", "/api/engines/claude-code/login/advance", { kind: "code", code: "wrong" })
    ).json(),
  );
  expect(wrong).toMatchObject({ step: "open-url", problem: "wrong-code" });
  const right = LoginStep.parse(
    await (
      await call("POST", "/api/engines/claude-code/login/advance", { kind: "code", code: "abc" })
    ).json(),
  );
  expect(right.step).toBe("done");
  expect((await info("claude-code")).status.loggedIn).toBe(true);
});

test("an answer with no login running is refused", async () => {
  await call("DELETE", "/api/engines/antigravity/login");
  const response = await call("POST", "/api/engines/antigravity/login/advance", { kind: "code", code: "x" });
  expect(response.status).toBe(409);
});

test("cancel ends the login", async () => {
  await call("POST", "/api/engines/pi/fake-reset", { installed: true, loggedIn: false });
  await call("POST", "/api/engines/pi/login");
  expect((await call("DELETE", "/api/engines/pi/login")).status).toBe(204);
  expect((await info("pi")).login).toEqual({ step: "idle" });
});

test("validate runs a real turn, and names a missing login", async () => {
  await call("POST", "/api/engines/antigravity/fake-reset", { installed: true, loggedIn: true });
  const good = ValidateResult.parse(await (await call("POST", "/api/engines/antigravity/validate")).json());
  expect(good).toEqual({ ok: true });
  await call("POST", "/api/engines/antigravity/fake-reset", { installed: true, loggedIn: false });
  const bad = ValidateResult.parse(await (await call("POST", "/api/engines/antigravity/validate")).json());
  expect(bad).toMatchObject({ ok: false, problem: "login" });
});

test("the default engine is kept and announced", async () => {
  const response = await call("PUT", "/api/engines/default", { engine: "pi" });
  expect(await response.json()).toEqual({ engine: "pi" });
  const list = EngineList.parse(await (await call("GET", "/api/engines")).json());
  expect(list.default).toBe("pi");
  expect(events.some((envelope) => envelope.type === "engines.default")).toBe(true);
});

test("without the fake engine, an engine with no adapter is not available, and reset is refused", async () => {
  const realHome = await mkdtemp(join(tmpdir(), "agenthub-engines-real-"));
  const real = await startApp({ env: { AGENTHUB_HOME: realHome, AGENTHUB_PORT: "0" }, adapters: [] });
  try {
    const list = EngineList.parse(await (await fetch(`${real.url}/api/engines`)).json());
    expect(list.engines.find((engine) => engine.name === "codex")?.available).toBe(false);
    const install = await fetch(`${real.url}/api/engines/codex/install`, { method: "POST" });
    expect(install.status).toBe(404);
    const reset = await fetch(`${real.url}/api/engines/codex/fake-reset`, {
      method: "POST",
      body: JSON.stringify({ installed: false, loggedIn: false }),
    });
    expect(reset.status).toBe(404);
  } finally {
    await real.stop();
    await rm(realHome, { recursive: true, force: true });
  }
});

test("an answer that does not fit the step is refused, and the login goes on", async () => {
  await call("POST", "/api/engines/claude-code/fake-reset", { installed: true, loggedIn: false });
  await call("POST", "/api/engines/claude-code/login");
  await until(async () => (await info("claude-code")).login.step === "choose");
  await call("POST", "/api/engines/claude-code/login/advance", { kind: "choose", option: "subscription" });
  await until(async () => (await info("claude-code")).login.step === "open-url");
  const response = await call("POST", "/api/engines/claude-code/login/advance", { kind: "key", key: "x" });
  expect(response.status).toBe(409);
  expect((await info("claude-code")).login.step).toBe("open-url");
});

test("a reset during an install leaves no old failure behind", async () => {
  await call("POST", "/api/engines/pi/fake-reset", { installed: false, loggedIn: false });
  await call("POST", "/api/engines/pi/install");
  await call("POST", "/api/engines/pi/fake-reset", { installed: false, loggedIn: false });
  await Bun.sleep(20);
  expect((await info("pi")).install.phase).toBe("idle");
});

test("log out removes the login", async () => {
  await call("POST", "/api/engines/codex/fake-reset", { installed: true, loggedIn: true });
  const after = EngineInfo.parse(await (await call("POST", "/api/engines/codex/logout")).json());
  expect(after.status.loggedIn).toBe(false);
});
