import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fakeOf } from "../../../../../src/server/features/backups/github/index.ts";
import { dayOf } from "../../../../../src/server/features/backups/place.ts";
import { unzipTo } from "../../../../../src/server/features/backups/zip.ts";
import { feature as chats } from "../../../../../src/server/features/chats/index.ts";
import type { Agent } from "../../../../../src/shared/agents.ts";
import { RestoreStatus, type RestoreBody } from "../../../../../src/shared/backups.ts";
import { ChatList, ChatSnapshot, type Chat, type ChatSummary } from "../../../../../src/shared/chats.ts";
import { read, tempFolder } from "./disk.ts";
import { startHub, type Hub } from "./hub.ts";

let root = "";
let remove: () => Promise<void>;
let hub: Hub;

beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  hub = await startHub(root, {}, [chats]);
});
afterEach(async () => {
  await hub.app.stop();
  await remove();
});

const list = async (): Promise<ChatSummary[]> =>
  ChatList.parse(await (await hub.call("GET", "/api/chats")).json()).chats;
const chat = async (id: string): Promise<Chat> =>
  ChatSnapshot.parse(await (await hub.call("GET", `/api/chats/${id}`)).json()).chat;

// Writes in a chat, and waits for the answer.
async function talk(agent: Agent, text: string, id: string = crypto.randomUUID()): Promise<string> {
  const body = { id: crypto.randomUUID(), text, newChatFor: agent.id };
  expect((await hub.call("POST", `/api/chats/${id}/messages`, body)).status).toBe(204);
  for (let tries = 0; tries < 300; tries += 1) {
    if ((await chat(id)).turns.at(-1)?.state === "done") return id;
    await Bun.sleep(10);
  }
  throw new Error(`The answer never came: ${JSON.stringify((await chat(id)).turns.at(-1), null, 1)}`);
}

const live = (): string => join(hub.backup, "Clase", ".agent-hub-chats");
const copied = async (): Promise<string[]> => (await readdir(live()).catch(() => [])).sort();
// The copy holds these chats as they are now.
const current = (ids: readonly string[]): Promise<unknown> =>
  hub.until(async (view) => {
    // The files are there a moment before the copy counts as whole.
    if (view.state !== "safe") return false;
    if (
      (await copied()).join() !==
      ids
        .map((id) => `${id}.json`)
        .sort()
        .join()
    )
      return false;
    for (const id of ids) {
      const text = await readFile(join(live(), `${id}.json`), "utf8").catch(() => "null");
      const copy = JSON.parse(text) as Chat | null;
      if (JSON.stringify(copy?.turns) !== JSON.stringify((await chat(id)).turns)) return false;
    }
    return true;
  });

async function restore(
  body: Omit<RestoreBody, "source" | "day">,
  source: unknown = null,
): Promise<RestoreStatus> {
  const from = source ?? { kind: "folder", path: hub.place };
  const started = await hub.call("POST", "/api/backups/restore", { source: from, day: null, ...body });
  expect(started.status).toBe(200);
  for (;;) {
    const now = RestoreStatus.parse(await (await hub.call("GET", "/api/backups/restore")).json());
    if (now.state !== "running") return now;
    await Bun.sleep(10);
  }
}

const texts = (found: Chat): string[] =>
  found.turns.flatMap((turn) => turn.messages.map((message) => message.text));

async function newComputer(): Promise<void> {
  await hub.app.stop();
  await rm(join(root, "home"), { recursive: true });
  hub = await startHub(root, {}, [chats]);
}

test("the chats go into the copy and the daily copy, and never into the agent's folder", async () => {
  const agent = await hub.addAgent("Clase");
  const other = await hub.addAgent("Otro");
  const id = await talk(agent, "Un ejercicio de fracciones");
  await talk(other, "Otra cosa");
  await hub.addPlace();
  await current([id]);
  await hub.until((view) => view.state === "safe");
  expect(await read(agent.folder)).toEqual({ "AGENTS.md": "I am Clase" });
  const day = join(root, "day");
  await unzipTo(join(hub.backup, "history", "Clase", `${dayOf(new Date())}.zip`), day);
  expect(await readdir(join(day, ".agent-hub-chats"))).toEqual([`${id}.json`]);
  // A new message comes soon, and a chat that the person deletes goes from the live copy.
  const second = await talk(agent, "Y ahora decimales");
  await talk(agent, "Más fáciles", id);
  await current([id, second]);
  await hub.call("DELETE", `/api/chats/${second}`);
  await current([id]);
});

test("on a new computer the chats come back, and the person can go on in them", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Un ejercicio de fracciones");
  await hub.addPlace();
  await current([id]);
  await newComputer();
  const parent = join(root, "new computer");
  const ended = await restore({ key: "Clase", to: { kind: "new", parent } });
  expect(ended).toMatchObject({ state: "done", problem: null, skipped: [] });
  expect(await read(join(parent, "Clase"))).toEqual({ "AGENTS.md": "I am Clase" });
  expect((await list()).map((each) => [each.id, each.agentId])).toEqual([[id, ended.agentId!]]);
  const back = await chat(id);
  expect(back).toMatchObject({ folder: join(parent, "Clase"), engine: null, engineSessionId: null });
  expect(texts(back)).toEqual(["Un ejercicio de fracciones"]);
  // The AI gets the conversation of before as text. The fake one finds "questions" in it, and asks.
  await hub.call("POST", `/api/chats/${id}/messages`, { id: crypto.randomUUID(), text: "Otro más" });
  await hub.until(async () => (await chat(id)).turns.at(-1)?.blocks[0]?.t === "questions");
  await hub.call("POST", `/api/chats/${id}/stop`, {});
  expect(texts(await chat(id))).toEqual(["Un ejercicio de fracciones", "Otro más"]);
  // The copy goes on with the same chat.
  await hub.addPlace();
  await current([id]);
});

test("a restore over an agent brings lost chats back, and leaves the others as they are", async () => {
  const agent = await hub.addAgent("Clase");
  const lost = await talk(agent, "Se borra");
  const kept = await talk(agent, "Se queda");
  await hub.addPlace();
  await current([lost, kept]);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  await hub.call("DELETE", `/api/chats/${lost}`);
  await talk(agent, "Y sigue", kept);
  const before = await chat(kept);
  const ended = await restore({ key: "Clase", to: { kind: "over", agentId: agent.id } });
  expect(ended).toMatchObject({ state: "done", problem: null });
  expect((await list()).map(({ id }) => id).sort()).toEqual([lost, kept].sort());
  expect(await chat(kept)).toEqual(before);
  expect(texts(await chat(lost))).toEqual(["Se borra"]);
  expect(await read(agent.folder)).toEqual({ "AGENTS.md": "I am Clase" });
});

test("a second agent from the same copy gets chats of its own", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  const ended = await restore({ key: "Clase", to: { kind: "new", parent: join(root, "second") } });
  const found = await list();
  expect(found).toHaveLength(2);
  const mine = found.find((each) => each.agentId === ended.agentId)!;
  expect(mine.id).not.toBe(id);
  await hub.call("DELETE", `/api/chats/${mine.id}`);
  expect(texts(await chat(id))).toEqual(["Hola"]);
});

test("a chat that cannot be read holds nothing else up, and the person hears of it", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  await writeFile(join(live(), "broken00.json"), "half a ch");
  const ended = await restore({ key: "Clase", to: { kind: "new", parent: join(root, "second") } });
  expect(ended).toMatchObject({ state: "done", skipped: [".agent-hub-chats/broken00.json"] });
  expect(await list()).toHaveLength(2);
});

test("a restore whose files cannot take their place shows no chat", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  await hub.call("DELETE", `/api/chats/${id}`);
  // The restore cannot tell the agents about the new folder, as when the disk just filled up.
  const agentsFile = join(root, "home", "state", "agents.json");
  await rm(agentsFile);
  await mkdir(agentsFile);
  const ended = await restore({ key: "Clase", to: { kind: "new", parent: join(root, "second") } });
  await rm(agentsFile, { recursive: true });
  expect(ended.state).toBe("failed");
  expect(await readdir(join(root, "home", "state", "chats"))).toEqual([]);
});

test("an agent whose folder is empty keeps its copy, chats and all", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  await rm(agent.folder, { recursive: true });
  await mkdir(agent.folder);
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => view.agents[0]?.problem === "empty");
  expect(await read(join(hub.backup, "Clase"))).toHaveProperty(["AGENTS.md"]);
  expect(await copied()).toEqual([`${id}.json`]);
});

test("GitHub holds the chats too, and gives them back", async () => {
  const github = fakeOf(hub.app.services)!;
  const saved = (): Record<string, string> => github.files("agent-hub-backup");
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Un ejercicio de fracciones");
  github.login = "approved";
  await hub.call("POST", "/api/backups/github/connect", {});
  const at = `Clase/.agent-hub-chats/${id}.json`;
  await hub.until((view) => view.state === "safe" && at in saved());
  const ended = await restore(
    { key: "Clase", to: { kind: "new", parent: join(root, "second") } },
    { kind: "github" },
  );
  expect(ended).toMatchObject({ state: "done", skipped: [] });
  const mine = (await list()).find((each) => each.agentId === ended.agentId)!;
  expect(texts(await chat(mine.id))).toEqual(["Un ejercicio de fracciones"]);
  await hub.call("DELETE", `/api/chats/${id}`);
  await hub.until(() => !(at in saved()));
});

test("a chat whose file was lost keeps its copy, until the person deletes a chat", async () => {
  const agent = await hub.addAgent("Clase");
  const lost = await talk(agent, "Se pierde");
  const broken = await talk(agent, "Se rompe");
  await hub.addPlace();
  await current([lost, broken]);
  await hub.app.stop();
  await rm(join(root, "home", "state", "chats", `${lost}.json`));
  await writeFile(join(root, "home", "state", "chats", `${broken}.json`), "half a ch");
  hub = await startHub(root, {}, [chats]);
  const third = await talk(agent, "Otra");
  await hub.until(async () => (await copied()).length === 3);
  await hub.call("DELETE", `/api/chats/${third}`);
  await hub.until(async () => (await copied()).length === 2);
  expect(await copied()).toEqual([lost, broken].map((id) => `${id}.json`).sort());
  // A restore over the agent brings both back.
  await hub.call("PATCH", "/api/backups", { enabled: false });
  expect((await restore({ key: "Clase", to: { kind: "over", agentId: agent.id } })).state).toBe("done");
  expect((await list()).flatMap((each) => [each.title]).sort()).toEqual(["Se pierde", "Se rompe"]);
});

test("reading a chat makes no new copy", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  const before = await stat(join(live(), `${id}.json`));
  await hub.call("POST", `/api/chats/${id}/seen`, { news: 1 });
  expect((await chat(id)).seen).toBe(1);
  await hub.call("POST", "/api/backups/now", {});
  await hub.until((view) => view.state === "safe");
  await Bun.sleep(200);
  expect((await stat(join(live(), `${id}.json`))).mtimeMs).toBe(before.mtimeMs);
});

test("restoring twice, or an agent that was removed, never brings a chat twice", async () => {
  const agent = await hub.addAgent("Clase");
  const other = await hub.addAgent("Otro");
  const id = await talk(agent, "Hola");
  await hub.addPlace();
  await current([id]);
  await hub.call("PATCH", "/api/backups", { enabled: false });
  for (const _ of [1, 2]) await restore({ key: "Clase", to: { kind: "over", agentId: other.id } });
  expect((await list()).filter((each) => each.agentId === other.id)).toHaveLength(1);
  // The person takes the agent off the list, removes its folder, and restores it in the same place.
  const parent = join(root, "same place");
  const first = await restore({ key: "Clase", to: { kind: "new", parent } });
  await hub.call("DELETE", `/api/agents/${first.agentId!}`);
  await rm(join(parent, "Clase"), { recursive: true });
  const again = await restore({ key: "Clase", to: { kind: "new", parent } });
  expect((await list()).filter((each) => each.agentId === again.agentId)).toHaveLength(1);
});

test("a power cut before the chats show: the next start shows them, or removes them", async () => {
  const agent = await hub.addAgent("Clase");
  const id = await talk(agent, "Hola");
  await hub.app.stop();
  const folder = join(root, "home", "state", "chats");
  const kept = JSON.parse(await readFile(join(folder, `${id}.json`), "utf8")) as Chat;
  const held = (name: string, where: string): Promise<void> =>
    writeFile(
      join(folder, `${name}.json`),
      JSON.stringify({ ...kept, id: name, agentId: "", folder: `restoring:${where}` }),
    );
  await held("shown000", agent.folder);
  await held("gone0000", join(root, "never made"));
  hub = await startHub(root, {}, [chats]);
  expect((await list()).map((each) => [each.id, each.agentId]).sort()).toEqual(
    [
      ["shown000", agent.id],
      [id, agent.id],
    ].sort(),
  );
  expect(await readdir(folder)).not.toContain("gone0000.json");
});
