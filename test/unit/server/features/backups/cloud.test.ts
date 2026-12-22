// Agents that live in a folder that a cloud program keeps online.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dayOf } from "../../../../../src/server/features/backups/place.ts";
import { feature as chats } from "../../../../../src/server/features/chats/index.ts";
import { Agent } from "../../../../../src/shared/agents.ts";
import { RestoreStatus, type BackupsView } from "../../../../../src/shared/backups.ts";
import { FolderAbout } from "../../../../../src/shared/protection.ts";
import { put, read, tempFolder } from "./disk.ts";
import { startHub, twoDisks, type Hub } from "./hub.ts";

let root = "";
let remove: () => Promise<void>;
let hub: Hub;
let cloud = "";
let answers = true;
let disks = true;

const start = async (): Promise<void> => {
  hub = await startHub(root, {}, [chats], {
    synced: () =>
      answers
        ? Promise.resolve([{ program: "google-drive", path: cloud }])
        : Promise.reject(new Error("no answer")),
    diskOf: (path) => (disks ? twoDisks(root).diskOf(path) : Promise.reject(new Error("no answer"))),
  });
};
beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  answers = true;
  disks = true;
  cloud = join(await realpath(root), "Mi unidad");
  await mkdir(cloud);
  await start();
});
afterEach(async () => {
  await hub.app.stop();
  await remove();
});

const safe = (view: BackupsView): boolean => view.state === "safe";
const local = (...path: string[]): string =>
  join(hub.app.services.paths.state, "daily", "Agent Hub Backup", ...path);
const inCloud = async (name: string, files: Record<string, string>): Promise<Agent> => {
  const folder = join(cloud, "Agents", name);
  await put(folder, files);
  return Agent.parse(await (await hub.call("POST", "/api/agents/add", { folder })).json());
};
const say = async (agent: Agent): Promise<string> => {
  const id = crypto.randomUUID();
  const body = { id: crypto.randomUUID(), text: "Hola", newChatFor: agent.id };
  expect((await hub.call("POST", `/api/chats/${id}/messages`, body)).status).toBe(204);
  return id;
};

test("an agent in the cloud folder is safe with no place, and keeps its days on this computer", async () => {
  const agent = await inCloud("Clase", { "AGENTS.md": "one" });
  const view = await hub.until((now) => safe(now) && now.agents[0]?.lastCopyAt !== null);
  expect(view.agents[0]?.protection).toEqual({ by: "online", program: "google-drive", chatsHere: true });
  expect(view.places).toMatchObject([{ kind: "computer", problem: null }]);
  expect(await readdir(local("history", "Clase"))).toEqual([`${dayOf(new Date())}.zip`]);
  // Nothing of Agent Hub goes to a folder that the person did not pick.
  expect(await readdir(cloud)).toEqual(["Agents"]);
  await writeFile(join(agent.folder, "AGENTS.md"), "a mistake");

  const started = await hub.call("POST", "/api/backups/restore", {
    source: { kind: "folder", path: view.places[0]!.path },
    key: "Clase",
    day: dayOf(new Date()),
    to: { kind: "over", agentId: agent.id },
  });
  expect(started.status).toBe(200);
  for (let tries = 0; tries < 500; tries += 1) {
    const status = RestoreStatus.parse(await (await hub.call("GET", "/api/backups/restore")).json());
    if (status.state !== "running") {
      expect(status).toMatchObject({ state: "done", problem: null });
      break;
    }
    await Bun.sleep(10);
  }
  expect(await read(agent.folder)).toEqual({ "AGENTS.md": "one" });
});

test("a place in the same cloud takes only the chats, and leaves an older copy as it is", async () => {
  const old = join(cloud, "Agent Hub Backup", "Clase");
  await put(old, { "AGENTS.md": "older", "memory/old.md": "old" });
  const agent = await inCloud("Clase", { "AGENTS.md": "one" });
  const chat = await say(agent);
  await hub.addPlace(cloud);
  const kept = join(cloud, "Agent Hub Backup", ".agent-hub", "lives-here", agent.id);
  const view = await hub.until(
    (now) => safe(now) && existsSync(join(kept, ".agent-hub-chats", `${chat}.json`)),
  );
  expect(view.agents[0]?.protection.chatsHere).toBe(false);
  expect(view.places.find((place) => place.kind === "folder")).toMatchObject({
    home: true,
    online: "google-drive",
  });
  expect(JSON.parse(await readFile(`${kept}.json`, "utf8"))).toMatchObject({
    name: "Clase",
    folder: "Agents/Clase",
  });
  await writeFile(join(agent.folder, "new.md"), "new");
  await hub.until(() => existsSync(local("Clase", "new.md")));
  expect(await read(old)).toEqual({ "AGENTS.md": "older", "memory/old.md": "old" });
  // The chat leaves the place only when the person deletes it.
  await hub.call("DELETE", `/api/chats/${chat}`);
  await hub.until(() => !existsSync(join(kept, ".agent-hub-chats", `${chat}.json`)));
});

test("an agent outside the cloud folder is copied into it", async () => {
  await hub.addAgent("Cocina");
  await inCloud("Clase", { "AGENTS.md": "one" });
  expect((await hub.until((now) => now.agents.length === 2 && now.state === "part")).state).toBe("part");
  await hub.addPlace(cloud);
  const view = await hub.until(safe);
  expect(view.agents.map((agent) => agent.protection.by)).toEqual(["copied", "online"]);
  expect((await readdir(join(cloud, "Agent Hub Backup"))).sort()).toEqual([
    ".agent-hub",
    "Cocina",
    "history",
  ]);
});

test("a cloud folder that empties itself keeps the copies on this computer", async () => {
  const agent = await inCloud("Clase", { "AGENTS.md": "one", "memory/a.md": "a" });
  await hub.until(() => existsSync(local("Clase", "memory", "a.md")));
  await rm(join(agent.folder, "memory"), { recursive: true });
  await rm(join(agent.folder, "AGENTS.md"));
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((now) => now.agents[0]?.problem === "empty");
  await rm(join(cloud, "Agents"), { recursive: true });
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((now) => now.agents[0]?.problem === "missing");
  expect(await read(local("Clase"))).toMatchObject({ "AGENTS.md": "one" });
  expect(await readdir(local("history", "Clase"))).toHaveLength(1);
});

test("the daily copies are there for a restore after the cloud folder and the agent are gone", async () => {
  const agent = await inCloud("Clase", { "AGENTS.md": "one" });
  await hub.until(safe);
  await rm(cloud, { recursive: true });
  await hub.call("POST", "/api/backups/now", {});
  const gone = await hub.until((now) => now.agents[0]?.problem === "missing");
  expect(gone.places.map((place) => place.kind)).toEqual(["computer"]);
  await hub.call("DELETE", `/api/agents/${agent.id}`);
  const after = await hub.until((now) => now.agents.length === 0);
  expect(after.places.map((place) => place.kind)).toEqual(["computer"]);
});

test("what a link brings from outside the cloud folder is copied whole", async () => {
  const outside = join(root, "Fotos");
  await put(outside, { "a.txt": "photo" });
  const folder = join(cloud, "Agents", "Clase");
  await put(folder, { "AGENTS.md": "one" });
  await symlink(outside, join(folder, "fotos"), "junction");
  await hub.call("POST", "/api/agents/add", { folder });
  await hub.addPlace(cloud);
  const view = await hub.until(safe);
  expect(view.agents[0]?.protection.by).toBe("copied");
  expect(await read(join(cloud, "Agent Hub Backup", "Clase"))).toMatchObject({ "fotos/a.txt": "photo" });
});

test("a link that goes through the cloud folder and then out of it counts too", async () => {
  const outside = join(root, "Fotos");
  await put(outside, { "a.txt": "photo" });
  await put(join(cloud, "Compartido"), { "b.txt": "b" });
  await symlink(outside, join(cloud, "Compartido", "fotos"), "junction");
  // A link back up must not go round for ever.
  await symlink(cloud, join(cloud, "Compartido", "arriba"), "junction");
  const folder = join(cloud, "Agents", "Clase");
  await put(folder, { "AGENTS.md": "one" });
  await symlink(join(cloud, "Compartido"), join(folder, "compartido"), "junction");
  await hub.call("POST", "/api/agents/add", { folder });
  const view = await hub.until((now) => now.agents.length === 1);
  expect(view.agents[0]?.protection.by).not.toBe("online");
});

test("a place that hangs does not hold the copies of the others back", async () => {
  await hub.app.stop();
  const lost = join(root, "Red");
  await mkdir(lost);
  const usual = twoDisks(root);
  let hangs = false;
  hub = await startHub(root, {}, [chats], {
    diskOf: (path) => (hangs && path === lost ? new Promise(() => undefined) : usual.diskOf(path)),
    answerMs: 50,
  });
  await hub.addPlace();
  await hub.addPlace(lost);
  hangs = true;
  await hub.addAgent("Cocina");
  const view = await hub.until(safe);
  expect(view.agents[0]?.protection.by).toBe("copied");
  expect(existsSync(join(hub.backup, "Cocina", "AGENTS.md"))).toBe(true);
});

test("the chats come back to the place when somebody removes them there", async () => {
  const agent = await inCloud("Clase", { "AGENTS.md": "one" });
  const file = `${await say(agent)}.json`;
  await hub.addPlace(cloud);
  const kept = join(cloud, "Agent Hub Backup", ".agent-hub", "lives-here");
  const chat = join(kept, agent.id, ".agent-hub-chats", file);
  await hub.until((now) => safe(now) && existsSync(chat));
  // Only the chats go, and their record stays.
  await rm(join(kept, agent.id), { recursive: true });
  await hub.call("PATCH", "/api/backups", { historyDays: 30 });
  await hub.until(() => existsSync(chat));
  await rm(kept, { recursive: true });
  await hub.call("PATCH", "/api/backups", { historyDays: 7 });
  await hub.until(async () => (await readdir(kept).catch(() => [])).length > 0);
});

test("a computer that does not answer for a moment changes nothing", async () => {
  await inCloud("Clase", { "AGENTS.md": "one" });
  await hub.addPlace(cloud);
  await hub.until(safe);
  answers = false;
  await hub.call("PATCH", "/api/backups", { historyDays: 7 });
  await hub.addAgent("Cocina");
  const view = await hub.until((now) => safe(now) && now.agents.length === 2);
  expect(view.agents[0]?.protection.by).toBe("online");
  expect(await readdir(join(cloud, "Agent Hub Backup"))).not.toContain("Clase");
});

test("a disk that nobody can tell for a moment keeps its last answer", async () => {
  await hub.addAgent("Cocina");
  await hub.addPlace();
  await hub.until(safe);
  disks = false;
  await hub.call("PATCH", "/api/backups", { historyDays: 7 });
  expect((await hub.view()).agents[0]?.protection.by).toBe("copied");
});

test("tells at once what a folder means for an agent in it", async () => {
  const about = async (path: string): Promise<FolderAbout> =>
    FolderAbout.parse(
      await (await hub.call("GET", `/api/backups/about?path=${encodeURIComponent(path)}`)).json(),
    );
  const plain = join(root, "agents", "Clase");
  await mkdir(plain, { recursive: true });
  expect(await about(plain)).toEqual({
    protection: { by: "none", program: null, chatsHere: true },
    copies: [],
    enabled: true,
  });
  expect((await about(join(cloud, "x"))).protection.by).toBe("online");
  // A link out of the cloud folder: no place takes a copy yet, so the page must offer one.
  await mkdir(join(cloud, "Enlace"));
  await symlink(plain, join(cloud, "Enlace", "fuera"), "junction");
  expect(await about(join(cloud, "Enlace"))).toMatchObject({ protection: { by: "none" }, copies: [] });
  await hub.addPlace();
  const place = await realpath(hub.place);
  expect(await about(plain)).toMatchObject({
    protection: { by: "copied" },
    copies: [{ kind: "folder", path: place }],
  });
  await put(plain, { ".git/config": '[remote "origin"]\n\turl = https://example.org/x.git\n' });
  await hub.call("PATCH", "/api/backups", { enabled: false });
  expect((await about(plain)).protection.by).toBe("own-copy");
  expect((await hub.call("GET", "/api/backups/about?path=x")).status).toBe(400);
});

test("the app stops at once while the computer still thinks", async () => {
  await hub.app.stop();
  const never = Promise.withResolvers<never>();
  hub = await startHub(root, {}, [chats], { synced: () => never.promise });
  const before = Date.now();
  await hub.app.stop();
  expect(Date.now() - before).toBeLessThan(1_000);
  await start();
});
