// Where the agents live: the choice of the setup, and the agents that another computer left there.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { feature as chats } from "../../../../../src/server/features/chats/index.ts";
import { Agent, AgentDefaults, AgentList } from "../../../../../src/shared/agents.ts";
import { ChatList, ChatSnapshot } from "../../../../../src/shared/chats.ts";
import { CloudChoices, FolderLook } from "../../../../../src/shared/protection.ts";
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
