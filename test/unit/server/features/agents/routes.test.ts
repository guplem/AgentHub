import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, parse } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { agentsOf } from "../../../../../src/server/features/agents/index.ts";
import {
  Agent,
  AgentDetail,
  AgentTemplateView,
  agentsChanged,
  type AgentEntry,
} from "../../../../../src/shared/agents.ts";
import { readEvent, type EventEnvelope } from "../../../../../src/shared/events.ts";
import { makeJobSearchAgent } from "./fixture.ts";

let home = "";
let disk = "";
let app: RunningApp;
const events: EventEnvelope[] = [];

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-agents-"));
  disk = join(home, "disk");
  await mkdir(disk, { recursive: true });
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
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

// Every file of a folder with its content, to prove that nothing changed.
async function snapshot(folder: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const path of (await readdir(folder, { recursive: true })).sort()) {
    const content = await readFile(join(folder, path)).catch(() => null);
    files[path] = content === null ? "(folder)" : content.toString("base64");
  }
  return files;
}

const lastList = (): AgentEntry[] | undefined =>
  events
    .map((envelope) => readEvent(agentsChanged, envelope))
    .filter((data) => data !== null)
    .at(-1)?.agents;

test("the list starts empty, and new agents go to Documents/Agents by default", async () => {
  expect(await (await call("GET", "/api/agents")).json()).toEqual([]);
  const defaults = (await (await call("GET", "/api/agents/defaults")).json()) as { parent: string };
  expect(defaults.parent).toEndWith(join("Documents", "Agents"));
});

test("creates an agent with the standard layout, and remembers the place", async () => {
  const response = await call("POST", "/api/agents/create", {
    name: "Gym routines",
    purpose: "Track my lifts.",
    color: "green",
    parent: disk,
    language: "en",
  });
  expect(response.status).toBe(200);
  const agent = Agent.parse(await response.json());
  expect(agent).toMatchObject({
    name: "Gym routines",
    folder: join(disk, "Gym routines"),
    color: "green",
    icon: "bot",
    engine: null,
    trust: "ask",
    backup: true,
  });
  expect((await readdir(agent.folder)).sort()).toEqual([
    "AGENTS.md",
    "CLAUDE.md",
    "exports",
    "memory",
    "skills",
  ]);
  expect(await (await call("GET", "/api/agents/defaults")).json()).toEqual({ parent: disk });
  expect(lastList()?.map((entry) => entry.agent.id)).toEqual([agent.id]);
  expect(await agentsOf(app.services).get(agent.id)).toEqual(agent);
});

test("creates an agent from a template, which then is no longer suggested", async () => {
  const views = async (): Promise<AgentTemplateView[]> =>
    AgentTemplateView.array().parse(await (await call("GET", "/api/agents/templates")).json());
  expect((await views()).map(({ id, have }) => [id, have])).toEqual([["personal-assistant", false]]);
  const body = { name: "Nora", purpose: "", color: "teal", parent: disk, language: "es" };
  const unknown = await call("POST", "/api/agents/create", { ...body, template: "nothing" });
  expect(unknown.status).toBe(400);
  const agent = Agent.parse(
    await (await call("POST", "/api/agents/create", { ...body, template: "personal-assistant" })).json(),
  );
  expect(agent.firstMessage).toContain("Vamos a conocernos");
  expect(agent.icon).toBe("bot");
  const detail = AgentDetail.parse(await (await call("GET", `/api/agents/${agent.id}`)).json());
  expect(detail.layout).toMatchObject({ panel: true, memory: "memory" });
  expect(detail.layout.skills.map(({ name }) => name)).toContain("conocerme");
  expect((await views())[0]?.have).toBe(true);
  // Another agent keeps no first message, and a removed one is suggested again.
  expect((await agentsOf(app.services).list())[0]?.firstMessage).toBeUndefined();
  await call("DELETE", `/api/agents/${agent.id}`);
  expect((await views())[0]?.have).toBe(false);
});

test("refuses to create an agent in a folder that holds something", async () => {
  await mkdir(join(disk, "Taken"));
  await writeFile(join(disk, "Taken", "mine.txt"), "keep");
  const response = await call("POST", "/api/agents/create", {
    name: "Taken",
    purpose: "",
    color: "blue",
    parent: disk,
    language: "en",
  });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "name-taken" });
  const again = await call("POST", "/api/agents/create", {
    name: "Gym  routines",
    purpose: "",
    color: "blue",
    parent: disk,
    language: "en",
  });
  expect(await again.json()).toEqual({ error: "name-taken" });
});

test("adds the folder of a real agent that has only CLAUDE.md, without a warning or a change", async () => {
  const folder = await makeJobSearchAgent(disk);
  const before = await snapshot(folder);
  const response = await call("POST", "/api/agents/add", { folder });
  expect(response.status).toBe(200);
  const agent = Agent.parse(await response.json());
  expect(agent.name).toBe("Búsqueda de empleo");
  expect(agent.color).not.toBe("green");
  const detail = AgentDetail.parse(await (await call("GET", `/api/agents/${agent.id}`)).json());
  expect(detail.layout).toMatchObject({ instructions: "claude", memory: "data", warnings: [] });
  expect(detail.layout.skills.map((skill) => skill.name)).toEqual(["cover-letter", "tailor cv"]);
  await call("GET", "/api/agents");
  expect(await snapshot(folder)).toEqual(before);
});

test("refuses a folder that is already in the list, or that does not exist", async () => {
  const again = await call("POST", "/api/agents/add", { folder: join(disk, "Gym routines") });
  expect(again.status).toBe(409);
  expect(await again.json()).toEqual({ error: "already-added" });
  const missing = await call("POST", "/api/agents/add", { folder: join(disk, "nowhere") });
  expect(missing.status).toBe(400);
  expect(await missing.json()).toEqual({ error: "folder-missing" });
  await writeFile(join(disk, "a-file.txt"), "x");
  const file = await call("POST", "/api/agents/add", { folder: join(disk, "a-file.txt") });
  expect(await file.json()).toEqual({ error: "not-a-folder" });
  for (const folder of [homedir(), parse(disk).root]) {
    const broad = await call("POST", "/api/agents/add", { folder });
    expect(await broad.json()).toEqual({ error: "too-broad" });
  }
});

test("lists a folder with no instructions with a warning", async () => {
  await mkdir(join(disk, "Plain"));
  const agent = Agent.parse(
    await (await call("POST", "/api/agents/add", { folder: join(disk, "Plain") })).json(),
  );
  const list = (await (await call("GET", "/api/agents")).json()) as AgentEntry[];
  expect(list.find((entry) => entry.agent.id === agent.id)?.warnings).toEqual(["no-instructions"]);
});

test("updates the settings of an agent", async () => {
  const [first] = await agentsOf(app.services).list();
  const response = await call("PATCH", `/api/agents/${first?.id ?? ""}`, {
    name: "My gym",
    color: "teal",
    icon: "dumbbell",
    engine: "claude-code",
    trust: "full",
    backup: false,
  });
  expect(await response.json()).toMatchObject({
    name: "My gym",
    color: "teal",
    icon: "dumbbell",
    engine: "claude-code",
    trust: "full",
    backup: false,
  });
  expect(lastList()?.[0]?.agent.name).toBe("My gym");
  const bad = await call("PATCH", `/api/agents/${first?.id ?? ""}`, { color: "black" });
  expect(bad.status).toBe(400);
});

test("removes an agent from the list but keeps its folder", async () => {
  const [first] = await agentsOf(app.services).list();
  const id = first?.id ?? "";
  expect((await call("DELETE", `/api/agents/${id}`)).status).toBe(204);
  expect(await agentsOf(app.services).get(id)).toBeNull();
  expect(await readdir(join(disk, "Gym routines"))).toContain("AGENTS.md");
  expect(lastList()?.some((entry) => entry.agent.id === id)).toBe(false);
  expect((await call("DELETE", `/api/agents/${id}`)).status).toBe(404);
  expect((await call("GET", `/api/agents/${id}`)).status).toBe(404);
});
