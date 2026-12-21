import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { AgentEntry } from "../../../../../src/shared/agents.ts";

let home = "";
let app: RunningApp;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-demo-agents-"));
  app = await startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" },
    demo: true,
  });
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("the demo has five agents, and the one with only CLAUDE.md has no warning", async () => {
  const response = await fetch(`${app.url}/api/agents`);
  expect(response.status).toBe(200);
  const entries = AgentEntry.array().parse(await response.json());
  expect(entries).toHaveLength(5);
  const knots = entries.find((entry) => entry.agent.name === "Knot bracelets");
  expect(knots?.warnings).toEqual([]);
  expect(entries.find((entry) => entry.agent.name === "Home recipes")?.agent.trust).toBe("full");
  expect(entries.find((entry) => entry.agent.name === "Invoices")?.agent.backup).toBe(false);
});
