import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BackupsView } from "../../../../../src/shared/backups.ts";
import { put, tempFolder } from "./disk.ts";
import { startHub, type Hub } from "./hub.ts";

let root = "";
let remove: () => Promise<void>;
let hub: Hub;

beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  hub = await startHub(root);
});
afterEach(async () => {
  await hub.app.stop();
  await remove();
});

const text = (...path: string[]): string => {
  try {
    return readFileSync(join(hub.backup, ...path), "utf8");
  } catch {
    return "";
  }
};
const safe = (view: BackupsView): boolean => view.state === "safe";
const errorOf = async (response: Response): Promise<string> =>
  ((await response.json()) as { error: string }).error;

test("with no place it says so, and a place brings a copy of every agent", async () => {
  await hub.addAgent("Clase");
  await hub.addAgent("Cocina");
  expect((await hub.view()).state).toBe("no-place");
  await hub.addPlace();
  const view = await hub.until(safe);
  expect(view.agents.every((agent) => agent.lastCopyAt !== null)).toBe(true);
  expect(view.lastCopyAt).not.toBeNull();
  expect(text("Clase", "AGENTS.md")).toStartWith("I am Clase");
  expect(text("Cocina", "AGENTS.md")).toStartWith("I am Cocina");
  expect(await readdir(join(hub.backup, "history", "Clase"))).toHaveLength(1);
});

test("a change reaches the copy by itself, also in a new folder", async () => {
  const agent = await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await writeFile(join(agent.folder, "memory.md"), "remember");
  await hub.until(() => text("Clase", "memory.md") === "remember");
  await mkdir(join(agent.folder, "exports", "año"), { recursive: true });
  await writeFile(join(agent.folder, "exports", "año", "lista.md"), "one");
  await hub.until(() => text("Clase", "exports", "año", "lista.md") === "one");
  await rm(join(agent.folder, "memory.md"));
  await hub.until(() => !existsSync(join(hub.backup, "Clase", "memory.md")));
});

test("a new agent is copied too, and an agent switched off is not", async () => {
  await hub.addPlace();
  expect((await hub.view()).state).toBe("nothing");
  const agent = await hub.addAgent("Clase");
  await hub.until(safe);
  await hub.call("PATCH", `/api/agents/${agent.id}`, { backup: false });
  await hub.until((view) => view.state === "nothing");
  await writeFile(join(agent.folder, "later.md"), "x");
  const other = await hub.addAgent("Otra");
  await hub.until((view) => view.agents.some((each) => each.id === other.id && each.lastCopyAt !== null));
  await Bun.sleep(150);
  expect(text("Clase", "later.md")).toBe("");
  expect(text("Clase", "AGENTS.md")).not.toBe("");
});

test("the general switch stops every copy, and turning it on catches up", async () => {
  const agent = await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  expect((await hub.view()).state).toBe("off");
  await writeFile(join(agent.folder, "a.md"), "while off");
  await Bun.sleep(200);
  expect(text("Clase", "a.md")).toBe("");
  await hub.call("PATCH", "/api/backups", { enabled: true, historyDays: 7 });
  await hub.until((view) => safe(view) && text("Clase", "a.md") === "while off");
  expect((await hub.view()).historyDays).toBe(7);
});

test("a disk that is away is calm, and catches up when it comes back", async () => {
  const agent = await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await rename(hub.place, `${hub.place} away`);
  await writeFile(join(agent.folder, "a.md"), "meanwhile");
  const away = await hub.until((view) => view.state === "offline");
  expect(away.places[0]?.problem).toBe("offline");
  expect(existsSync(hub.place)).toBe(false);
  await rename(`${hub.place} away`, hub.place);
  await hub.until((view) => safe(view) && text("Clase", "a.md") === "meanwhile");
});

test("a place whose copies are gone waits for the person, who starts again", async () => {
  const agent = await hub.addAgent("Clase");
  const added = await hub.addPlace();
  await hub.until(safe);
  await rm(hub.backup, { recursive: true });
  await writeFile(join(agent.folder, "a.md"), "new");
  const changed = await hub.until((view) => view.state === "problem");
  expect(changed.places[0]?.problem).toBe("changed");
  expect(existsSync(hub.backup)).toBe(false);
  await hub.call("POST", `/api/backups/places/${added.places[0]!.id}/again`, {});
  await hub.until(safe);
  expect(text("Clase", "a.md")).toBe("new");
});

test("an agent whose folder is gone or empty keeps its copy", async () => {
  const agent = await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await rm(agent.folder, { recursive: true });
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => view.agents[0]?.problem === "missing");
  await mkdir(agent.folder);
  await hub.call("POST", "/api/backups/now", {});
  const view = await hub.until((now) => now.agents[0]?.problem === "empty");
  expect(view.state).toBe("problem");
  expect(text("Clase", "AGENTS.md")).not.toBe("");
  await put(agent.folder, { "AGENTS.md": "back" });
  await hub.call("POST", "/api/backups/now", {});
  await hub.until(safe);
  expect(text("Clase", "AGENTS.md")).toBe("back");
});

test("refuses a place whose backup holds an agent, that is inside one, is there already, or does not exist", async () => {
  const agent = await hub.addAgent("Clase", { "a/b.md": "x" });
  const add = async (path: string): Promise<string> =>
    errorOf(await hub.call("POST", "/api/backups/places", { path }));
  expect(await add(agent.folder)).toBe("inside-agent");
  expect(await add(join(agent.folder, "a"))).toBe("inside-agent");
  expect(await add(join(root, "nowhere"))).toBe("folder-missing");
  expect(await add("relative")).toBe("folder-missing");
  await hub.addPlace();
  expect(await add(hub.place)).toBe("already-added");
  // The backup folder itself means the place around it.
  expect(await add(hub.backup)).toBe("already-added");
  // Inside the backup, the outer copy would take the inner one for old files.
  await hub.until(safe);
  expect(await add(join(hub.backup, "Clase"))).toBe("inside-backup");
  expect(await add(hub.app.services.paths.state)).toBe("inside-backup");
  expect((await hub.view()).places).toHaveLength(1);
});

test("a folder inside a backup is refused as an agent, also as the home of a new one", async () => {
  await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  const folder = join(hub.backup, "Clase");
  const refused = await hub.call("POST", "/api/agents/add", { folder, name: "Copia" });
  expect(await errorOf(refused)).toBe("inside-backup");
  const body = { name: "Nueva", purpose: "", color: "blue", parent: hub.backup, language: "es" };
  expect(await errorOf(await hub.call("POST", "/api/agents/create", body))).toBe("inside-backup");
  expect(await readdir(hub.backup)).not.toContain("Nueva");
});

test("one place that is away does not hold the other one back, and a removed place keeps its copies", async () => {
  const agent = await hub.addAgent("Clase");
  const other = join(root, "Nube");
  await mkdir(other);
  await hub.addPlace();
  const both = await hub.addPlace(other);
  await hub.until(safe);
  await rm(other, { recursive: true });
  await writeFile(join(agent.folder, "a.md"), "new");
  await hub.until((view) => view.state === "offline" && text("Clase", "a.md") === "new");
  await hub.call("DELETE", `/api/backups/places/${both.places[1]!.id}`);
  await hub.until(safe);
  await hub.call("DELETE", `/api/backups/places/${both.places[0]!.id}`);
  expect((await hub.view()).state).toBe("no-place");
  expect(text("Clase", "a.md")).toBe("new");
});

test("after a restart it knows the places, and copies what changed meanwhile", async () => {
  const agent = await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await hub.app.stop();
  await writeFile(join(agent.folder, "a.md"), "while stopped");
  hub = await startHub(root);
  const view = await hub.until((now) => safe(now) && text("Clase", "a.md") === "while stopped");
  expect(view.places).toHaveLength(1);
});

test('a copy that was deleted by hand comes back with "Check now"', async () => {
  await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until(safe);
  await rm(join(hub.backup, "Clase"), { recursive: true });
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => safe(view) && text("Clase", "AGENTS.md") !== "");
});

test("turning the switch off stops the copy that runs", async () => {
  const files = Object.fromEntries(Array.from({ length: 400 }, (_, index) => [`${String(index)}.md`, "x"]));
  await hub.addAgent("Grande", files);
  await hub.addPlace();
  await hub.until((view) => view.places[0]?.copying !== null && view.places[0]!.copying.done > 5);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  await hub.until((view) => view.places[0]?.copying === null);
  expect((await readdir(join(hub.backup, "Grande"))).length).toBeLessThan(400);
  await hub.call("PATCH", "/api/backups", { enabled: true });
  await hub.until(safe);
  expect(await readdir(join(hub.backup, "Grande"))).toHaveLength(400);
}, 30_000);
