// Where the agents live: the choice of the setup, and the agents that another computer left there.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withoutTwins } from "../../../../../src/server/features/backups/arrivals.ts";
import { copyChats } from "../../../../../src/server/features/backups/residents.ts";
import { Turns } from "../../../../../src/server/features/backups/turns.ts";
import { inTime } from "../../../../../src/server/platform/in-time.ts";
import { feature as chats } from "../../../../../src/server/features/chats/index.ts";
import { Agent, AgentDefaults, AgentList } from "../../../../../src/shared/agents.ts";
import { ChatList, ChatSnapshot, type Chat, type ChatTurn } from "../../../../../src/shared/chats.ts";
import { CloudChoices, FolderLook, UsedAgents } from "../../../../../src/shared/protection.ts";
import { put, read, tempFolder } from "./disk.ts";
import { startHub, type Hub } from "./hub.ts";

let root = "";
let remove: () => Promise<void>;
let hub: Hub;
let cloud = "";

const start = async (): Promise<void> => {
  hub = await startHub(root, {}, [chats], {
    synced: () => Promise.resolve([{ program: "onedrive", path: cloud }]),
  });
};
beforeEach(async () => {
  const temporary = await tempFolder();
  ({ remove } = temporary);
  root = await realpath(temporary.path);
  cloud = join(root, "OneDrive");
  await mkdir(cloud);
  await start();
});
afterEach(async () => {
  await hub.app.stop();
  await remove();
});

const look = async (path: string): Promise<FolderLook> =>
  FolderLook.parse(
    await (await hub.call("GET", `/api/backups/look?path=${encodeURIComponent(path)}`)).json(),
  );
const choose = (path: string, online?: boolean): Promise<Response> =>
  hub.call("POST", "/api/backups/home", { path, ...(online === undefined ? {} : { online }) });
const parent = async (): Promise<string> =>
  AgentDefaults.parse(await (await hub.call("GET", "/api/agents/defaults")).json()).parent;
const create = async (name: string, where: string): Promise<Agent> =>
  Agent.parse(
    await (
      await hub.call("POST", "/api/agents/create", {
        name,
        purpose: "",
        color: "pink",
        parent: where,
        language: "es",
      })
    ).json(),
  );
const errorOf = async (response: Response): Promise<string> =>
  ((await response.json()) as { error: string }).error;

async function newComputer(): Promise<void> {
  await hub.app.stop();
  await rm(join(root, "home"), { recursive: true });
  await start();
}

test("offers the cloud folders of the computer", async () => {
  expect(CloudChoices.parse(await (await hub.call("GET", "/api/backups/choices")).json())).toEqual([
    { program: "onedrive", path: cloud },
  ]);
});

test("the cloud folder becomes the home of the new agents, and a place for the others", async () => {
  const before = await hub.addAgent("Cocina");
  expect(await look(cloud)).toMatchObject({ online: "onedrive", ask: false, home: join(cloud, "Agents") });
  expect((await choose(cloud)).status).toBe(200);
  expect(await parent()).toBe(join(cloud, "Agents"));
  await create("Clase", await parent());
  const view = await hub.until((now) => now.state === "safe" && now.agents.length === 2);
  expect(view.home).toMatchObject({ path: join(cloud, "Agents"), online: "onedrive" });
  expect(view.agents.map((agent) => agent.protection.by)).toEqual(["copied", "online"]);
  // Nobody moved the agent that was there.
  expect(await read(before.folder)).toEqual({ "AGENTS.md": "I am Cocina" });
  // Choosing it again adds nothing.
  await choose(join(cloud, "Agents"));
  expect((await hub.view()).places.filter((place) => place.kind === "folder")).toHaveLength(1);
});

test("one agent made somewhere else does not change the home that the person chose", async () => {
  await create("Antes", join(root, "agents"));
  expect(await parent()).toBe(join(root, "agents"));
  await choose(cloud);
  await create("Suelto", join(root, "agents"));
  expect(await parent()).toBe(join(cloud, "Agents"));
});

test("a folder that nobody can tell asks, and the answer counts and can change", async () => {
  const folder = join(root, "agents", "Nextcloud");
  await mkdir(folder, { recursive: true });
  expect(await look(folder)).toMatchObject({ online: null, ask: true, sameDisk: true });
  await choose(folder, true);
  expect(await look(folder)).toMatchObject({ online: "other", ask: true });
  await create("Clase", await parent());
  expect((await hub.until((now) => now.state === "safe")).agents[0]?.protection).toMatchObject({
    by: "online",
    program: "other",
  });
  await choose(folder, false);
  expect((await look(folder)).online).toBeNull();
  const view = await hub.until((now) => now.agents[0]?.protection.by === "same-disk");
  expect(view.state).not.toBe("safe");
});

test("another disk as the home is no backup", async () => {
  await mkdir(join(root, "USB"));
  expect(await look(join(root, "USB"))).toMatchObject({ online: null, ask: false, sameDisk: false });
  await choose(join(root, "USB"));
  await create("Clase", await parent());
  const view = await hub.until((now) => now.agents.length === 1);
  expect(view.places).toEqual([]);
  expect(view.agents[0]?.protection.by).toBe("none");
  expect(view.home).toMatchObject({ path: join(root, "USB"), online: null, sameDisk: false });
});

test("refuses a home inside a backup or inside an agent, and one that is not there", async () => {
  await hub.addAgent("Clase");
  await hub.addPlace();
  await hub.until((now) => now.state === "safe");
  expect(await errorOf(await choose(join(hub.backup, "Clase")))).toBe("inside-backup");
  const agent = (await hub.view()).agents[0]!;
  const list = AgentList.parse(await (await hub.call("GET", "/api/agents")).json());
  const { folder } = list.find((entry) => entry.agent.id === agent.id)!.agent;
  expect(await errorOf(await choose(folder))).toBe("inside-agent");
  expect(await errorOf(await choose(join(root, "nowhere")))).toBe("folder-missing");
  expect(await parent()).not.toContain("Agent Hub Backup");
});

test("on a new computer the agents of the cloud folder wait there, with their chats", async () => {
  await choose(cloud);
  const agent = await create("Clase", await parent());
  await hub.call("PATCH", `/api/agents/${agent.id}`, { icon: "book", name: "Mi clase" });
  const chat = crypto.randomUUID();
  const body = { id: crypto.randomUUID(), text: "Fracciones", newChatFor: agent.id };
  await hub.call("POST", `/api/chats/${chat}/messages`, body);
  const kept = join(cloud, "Agent Hub Backup", ".agent-hub", "lives-here", agent.id);
  await hub.until(
    (now) => now.state === "safe" && existsSync(join(kept, ".agent-hub-chats", `${chat}.json`)),
  );
  // Another one that no Agent Hub knows, and a folder that is no agent.
  await put(join(cloud, "Agents", "Viejo"), { "CLAUDE.md": "old" });
  await put(join(cloud, "Agents", "Fotos"), { "a.txt": "x" });
  const files = await read(agent.folder);

  await newComputer();
  const found = await look(cloud);
  expect(found.living.map(({ name, color, icon }) => ({ name, color, icon }))).toEqual([
    { name: "Mi clase", color: "pink", icon: "book" },
    { name: "Viejo", color: "blue", icon: "bot" },
  ]);
  expect(found.copies).toBe(0);
  await choose(cloud);
  const used = await hub.call("POST", "/api/backups/use", {
    path: cloud,
    folders: found.living.map((each) => each.folder),
  });
  expect(used.status).toBe(200);
  const agents = AgentList.parse(await (await hub.call("GET", "/api/agents")).json());
  expect(agents.map((entry) => entry.agent.name)).toEqual(["Mi clase", "Viejo"]);
  expect(await read(agent.folder)).toMatchObject({ "CLAUDE.md": files["CLAUDE.md"]! });
  const mine = ChatList.parse(await (await hub.call("GET", "/api/chats")).json()).chats;
  expect(mine.map((each) => each.agentId)).toEqual([agents[0]!.agent.id]);
  const { chat: back } = ChatSnapshot.parse(
    await (await hub.call("GET", `/api/chats/${mine[0]!.id}`)).json(),
  );
  expect(back.turns[0]?.messages[0]?.text).toBe("Fracciones");
  // They are in the list now, so nobody offers them again.
  expect((await look(cloud)).living).toEqual([]);
});

test("uses only folders that wait in that place", async () => {
  await put(join(root, "agents", "Otro"), { "AGENTS.md": "x" });
  const answer = await hub.call("POST", "/api/backups/use", {
    path: cloud,
    folders: [join(root, "agents", "Otro")],
  });
  expect(await errorOf(answer)).toBe("not-found");
});

test("tells about the copies in a backup, but not of an agent that lives there", async () => {
  await hub.addAgent("Cocina");
  await hub.addPlace(cloud);
  await hub.until((now) => now.state === "safe");
  await newComputer();
  expect(await look(cloud)).toMatchObject({ living: [], copies: 1 });
  expect(await readdir(cloud)).toEqual(["Agent Hub Backup"]);
});

// An agent in the cloud folder with one chat, copied to the place, and then a new computer.
async function leftBehind(place: string, folder: string): Promise<{ agent: Agent; chat: string }> {
  await mkdir(place, { recursive: true });
  await hub.addPlace(place);
  await put(folder, { "AGENTS.md": "x" });
  const agent = Agent.parse(await (await hub.call("POST", "/api/agents/add", { folder })).json());
  const chat = crypto.randomUUID();
  const body = { id: crypto.randomUUID(), text: "Hola", newChatFor: agent.id };
  await hub.call("POST", `/api/chats/${chat}/messages`, body);
  const file = join(kept(place, agent.id), ".agent-hub-chats", `${chat}.json`);
  await hub.until(async (now) => {
    const copy = await readFile(file, "utf8").catch(() => "");
    return now.state === "safe" && copy.includes('"state": "done"');
  });
  await newComputer();
  return { agent, chat };
}
const kept = (place: string, id: string): string =>
  join(place, "Agent Hub Backup", ".agent-hub", "lives-here", id);
const chatIds = async (): Promise<string[]> =>
  ChatList.parse(await (await hub.call("GET", "/api/chats")).json()).chats.map((each) => each.id);
const comes = (count: number): Promise<unknown> => hub.until(async () => (await chatIds()).length === count);

test("the chats come from a place in any folder of the cloud, also for an agent added by hand", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const { chat } = await leftBehind(join(cloud, "Copias"), folder);
  expect((await look(cloud)).living).toHaveLength(1);
  await hub.call("POST", "/api/agents/add", { folder });
  await comes(1);
  expect(await chatIds()).toEqual([chat]);
  // One that the person deletes here stays away.
  await hub.call("DELETE", `/api/chats/${chat}`);
  await Bun.sleep(300);
  expect(await chatIds()).toEqual([]);
});

test("a chat that is still on its way comes later", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const { agent, chat } = await leftBehind(cloud, folder);
  const file = join(kept(cloud, agent.id), ".agent-hub-chats", `${chat}.json`);
  const whole = await readFile(file, "utf8");
  await writeFile(file, "");
  const used = UsedAgents.parse(
    await (await hub.call("POST", "/api/backups/use", { path: cloud, folders: [folder] })).json(),
  );
  expect(used.chatsOnTheWay).toBe(true);
  expect(await chatIds()).toEqual([]);
  await writeFile(file, whole);
  await comes(1);
  // A second try, such as after a failure in the middle, changes nothing.
  const again = await hub.call("POST", "/api/backups/use", { path: cloud, folders: [folder] });
  expect(UsedAgents.parse(await again.json()).agents[0]?.id).toBe(used.agents[0]!.id);
  expect(await chatIds()).toHaveLength(1);
});

test("two ways to one folder give one agent, and a record with no name takes the one of its folder", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const { agent } = await leftBehind(cloud, folder);
  const file = `${kept(cloud, agent.id)}.json`;
  await writeFile(file, (await readFile(file, "utf8")).replace('"name": "Clase"', '"name": ""'));
  const link = join(root, "Enlace");
  await symlink(cloud, link, "junction");
  expect((await look(link)).living.map((each) => each.name)).toEqual(["Clase"]);
  await hub.call("POST", "/api/backups/use", { path: link, folders: [folder] });
  expect((await look(link)).living).toEqual([]);
});

test("an agent that waits does not hide the backup of another one with its name", async () => {
  await hub.addAgent("Clase");
  await hub.addPlace(cloud);
  await hub.until((now) => now.state === "safe");
  await put(join(cloud, "Agents", "Clase"), { "AGENTS.md": "another" });
  await newComputer();
  const found = await look(cloud);
  expect(found.living).toHaveLength(1);
  expect(found.copies).toBe(1);
});

test("a disk that only takes copies is no home any more", async () => {
  const usb = join(root, "USB");
  await mkdir(usb);
  await choose(usb);
  expect(await parent()).toBe(usb);
  await hub.call("POST", "/api/backups/places", { path: usb, onlyCopies: true });
  expect(await parent()).not.toContain("USB");
});

test("a home on the disk of its only backup says so", async () => {
  await hub.addPlace();
  await hub.addAgent("Cocina");
  await choose(hub.place);
  expect((await hub.view()).home.protection.by).toBe("same-disk");
});

test("a yes that the person takes back counts at once", async () => {
  const folder = join(root, "agents", "Nextcloud");
  await mkdir(folder, { recursive: true });
  await choose(folder, true);
  await create("Clase", folder);
  await hub.until((now) => now.agents[0]?.protection.by === "online");
  await hub.call("POST", "/api/backups/not-online", { path: folder });
  expect((await hub.view()).agents[0]?.protection.by).not.toBe("online");
});

test("two computers that went on in one chat keep both ways", () => {
  const turn = (id: string): ChatTurn => ({
    id,
    retryOf: null,
    messages: [],
    blocks: [],
    state: "done",
    failure: null,
    files: [],
    startedAt: "2026-12-22T10:00:00.000Z",
    endedAt: null,
  });
  const chat = (...turns: string[]): Chat => ({
    id: "c",
    agentId: "",
    folder: "",
    title: "Hola",
    createdAt: "2026-12-22T10:00:00.000Z",
    lastActivityAt: "2026-12-22T10:00:00.000Z",
    engine: null,
    engineSessionId: null,
    turns: turns.map(turn),
    queue: [],
    news: 0,
    seen: 0,
  });
  const from = (record: string, ...turns: string[]): { record: string; chat: Chat } => ({
    record,
    chat: chat(...turns),
  });
  const turnsOf = (chats: readonly Chat[]): string[] =>
    chats.map((each) => each.turns.map((one) => one.id).join(""));
  const names = (...found: { record: string; chat: Chat }[]): string[] =>
    turnsOf(withoutTwins(found).news).sort();
  expect(names(from("a", "1"), from("b", "1", "2"))).toEqual(["12"]);
  expect(names(from("a", "1", "2"), from("b", "1", "3"))).toEqual(["12", "13"]);
  // What this computer has stays, and a longer one from later comes beside it.
  const here = new Map([["c", chat("1", "2")]]);
  expect(withoutTwins([from("a", "1")], here).news).toEqual([]);
  const { news, shown } = withoutTwins([from("a", "1", "2", "3")], here);
  expect(news[0]?.turns).toHaveLength(3);
  expect(shown.get("a/c")).toBe(news[0]!.id);
  expect(news[0]?.id).not.toBe("c");
  // The next computer goes on in the second way. The one after it gets that way once, and whole.
  const first = withoutTwins([from("a", "1", "2"), from("b", "1", "3")]);
  const twin = first.news.find((each) => each.id !== "c")!;
  const later = { ...twin, turns: [...twin.turns, turn("4")] };
  const onLast = withoutTwins([
    from("a", "1", "2"),
    from("b", "1", "3"),
    { record: "c", chat: { ...chat("1", "2") } },
    { record: "c", chat: later },
  ]).news;
  expect(turnsOf(onLast).sort()).toEqual(["12", twin.turns.map((one) => one.id).join("") + "4"].sort());
  expect(new Set(onLast.map((each) => each.id)).size).toBe(2);
});

const recordOf = async (place: string, id: string): Promise<{ deleted: string[] }> =>
  JSON.parse(await readFile(`${kept(place, id)}.json`, "utf8")) as { deleted: string[] };

test("a chat that the person deleted on one computer stays away on the next one", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const { chat } = await leftBehind(cloud, folder);
  await choose(cloud);
  await hub.call("POST", "/api/backups/use", { path: cloud, folders: [folder] });
  await comes(1);
  const mine = AgentList.parse(await (await hub.call("GET", "/api/agents")).json())[0]!.agent;
  const file = join(kept(cloud, mine.id), ".agent-hub-chats", `${chat}.json`);
  await hub.until(() => existsSync(file));
  await hub.call("DELETE", `/api/chats/${chat}`);
  await hub.until(async () => (await recordOf(cloud, mine.id)).deleted.includes(chat));
  await newComputer();
  await hub.call("POST", "/api/backups/use", { path: cloud, folders: [folder] });
  await Bun.sleep(300);
  expect(await chatIds()).toEqual([]);
});

test("the record names exactly what the person deleted", async () => {
  const place = join(root, "Lugar");
  const agent = { ...(await hub.addAgent("Clase")), id: "mine" };
  const name = (id: string): string => `.agent-hub-chats/${id}.json`;
  const source = join(root, "chats");
  await put(source, { "c.json": "c", "h.json": "h" });
  const info = { size: 1, mtimeMs: 1, mode: 0o600 };
  const save = async (files: string[], dropped: string[]): Promise<string[]> => {
    await copyChats(place, agent, {
      real: { agent: agent.folder, place },
      scan: {
        files: new Map(files.map((id) => [name(id), info])),
        folders: new Set([".agent-hub-chats"]),
        unread: [],
        away: [],
        elsewhere: new Map(files.map((id) => [name(id), join(source, `${id}.json`)])),
        dropped: new Set(dropped.map(name)),
      },
      signal: new AbortController().signal,
      came: { "a/c": "c", "b/c": "h" },
    });
    return (await recordOf(place, "mine")).deleted.sort();
  };
  // Deleted before the place ever held it.
  expect(await save(["c"], ["h"])).toEqual(["b/c", "h"]);
  expect(await save([], ["h", "c"])).toEqual(["a/c", "b/c", "c", "h"]);
  // A restore brought one of them back.
  expect(await save(["c"], ["h"])).toEqual(["b/c", "h"]);
});

test("a chat in the middle of its answer waits for the end", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const { agent, chat } = await leftBehind(cloud, folder);
  const file = join(kept(cloud, agent.id), ".agent-hub-chats", `${chat}.json`);
  const whole = await readFile(file, "utf8");
  await writeFile(file, whole.replace('"state": "done"', '"state": "running"'));
  await hub.call("POST", "/api/agents/add", { folder });
  await Bun.sleep(300);
  expect(await chatIds()).toEqual([]);
  await writeFile(file, whole);
  await comes(1);
});

test("a restore to a folder that a record names shows each chat once", async () => {
  const folder = join(cloud, "Agents", "Clase");
  const usb = join(root, "USB");
  await mkdir(usb);
  await hub.addPlace(usb);
  const { agent, chat } = await leftBehind(cloud, folder);
  const chatsOf = join(kept(cloud, agent.id), ".agent-hub-chats");
  const copyOf = join(usb, "Agent Hub Backup", "Clase", ".agent-hub-chats");
  const whole = await readFile(join(chatsOf, `${chat}.json`), "utf8");
  for (let count = 0; count < 40; count += 1) {
    const id = crypto.randomUUID();
    for (const where of [chatsOf, copyOf])
      await writeFile(join(where, `${id}.json`), whole.replaceAll(chat, id));
  }
  await rm(folder, { recursive: true });
  const started = await hub.call("POST", "/api/backups/restore", {
    source: { kind: "folder", path: usb },
    key: "Clase",
    day: null,
    to: { kind: "new", parent: join(cloud, "Agents") },
  });
  expect(started.status).toBe(200);
  await comes(41);
  await Bun.sleep(400);
  expect(await chatIds()).toHaveLength(41);
}, 20_000); // Many files: the disk of a Windows runner can be slow.

test("work that hangs gives way to the next after a while", async () => {
  const gate = Promise.withResolvers<undefined>();
  const turns = new Turns();
  const stuck = turns.run(() => inTime(gate.promise, "late", 20));
  expect(await stuck).toBe("late");
  expect(await turns.run(() => Promise.resolve("next"))).toBe("next");
  // One piece of work that fails does not stop the ones after it.
  await turns.run(() => Promise.reject(new Error("no"))).catch(() => undefined);
  expect(await turns.run(() => Promise.resolve(1))).toBe(1);
});
