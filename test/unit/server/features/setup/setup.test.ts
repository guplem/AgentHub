import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { readEvent } from "../../../../../src/shared/events.ts";
import { setupChanged, SetupState, type SetupChange } from "../../../../../src/shared/setup.ts";

let home = "";
let app: RunningApp;
const start = async (): Promise<void> => {
  app = await startApp({
    env: {
      AGENTHUB_HOME: home,
      AGENTHUB_PORT: "0",
      AGENTHUB_ENGINE: "fake",
      AGENTHUB_TAILSCALE: "fake",
      AGENTHUB_GITHUB: "fake",
    },
  });
};
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-setup-"));
  await start();
});
afterEach(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

const send = (path: string, method: string, body: unknown): Promise<Response> =>
  fetch(`${app.url}${path}`, {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
const read = async (): Promise<SetupState> =>
  SetupState.parse(await (await fetch(`${app.url}/api/setup`)).json());
const change = async (body: SetupChange): Promise<SetupState> =>
  SetupState.parse(await (await send("/api/setup", "POST", body)).json());

test("a new copy starts with the AI, tells every page, and remembers after a restart", async () => {
  expect(await read()).toMatchObject({ finished: false, part: "ai" });
  const told: string[] = [];
  app.services.bus.subscribe((envelope) => {
    const state = readEvent(setupChanged, envelope);
    if (state !== null) told.push(state.part);
  });
  await change({ do: "settle", part: "ai", as: "done" });
  expect(told).toEqual(["backups"]);
  await app.stop();
  await start();
  expect(await read()).toMatchObject({ part: "backups", parts: { ai: "done", backups: "todo" } });
});

test("a copy that has an agent and an AI needs no setup", async () => {
  await send("/api/engines/default", "PUT", { engine: "codex" });
  expect((await read()).finished).toBe(false);
  const made = await send("/api/agents/create", "POST", {
    name: "Class",
    purpose: "",
    color: "blue",
    icon: "book",
    parent: home,
    language: "en",
  });
  expect(made.ok).toBe(true);
  expect((await read()).finished).toBe(true);
});
