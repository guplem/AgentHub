import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmod, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { Agent } from "../../../../../src/shared/agents.ts";
import { FoundBackup, RestoreStatus, type FoundAgent } from "../../../../../src/shared/backups.ts";
import { ChatSnapshot, type Chat } from "../../../../../src/shared/chats.ts";
import { feature as chats } from "../../../../../src/server/features/chats/index.ts";
import { feature as engines } from "../../../../../src/server/features/engines/index.ts";
import { rootOf } from "../../../../../src/server/features/backups/place.ts";
import { zipFolder } from "../../../../../src/server/features/backups/zip.ts";
import { put, read, tempFolder } from "./disk.ts";
import { safetyName, stagePrefix } from "../../../../../src/server/features/backups/restore-files.ts";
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

async function find(path = hub.place): Promise<FoundAgent[]> {
  const answer = await hub.call("POST", "/api/backups/restore/find", { kind: "folder", path });
  return FoundBackup.parse(await answer.json()).agents;
}

const status = async (): Promise<RestoreStatus> =>
  RestoreStatus.parse(await (await hub.call("GET", "/api/backups/restore")).json());

async function restore(
  key: string,
  to: { kind: "new"; parent: string } | { kind: "over"; agentId: string },
  day: string | null = null,
): Promise<RestoreStatus> {
  const source = { kind: "folder", path: hub.place };
  const started = await hub.call("POST", "/api/backups/restore", { source, key, day, to });
  expect(started.status).toBe(200);
  for (;;) {
    const now = await status();
    if (now.state !== "running") return now;
    await Bun.sleep(10);
  }
}

const agents = async (): Promise<Agent[]> =>
  ((await (await hub.call("GET", "/api/agents")).json()) as { agent: Agent }[]).map((entry) => entry.agent);

const files = { "AGENTS.md": "Soy Clase", "memory/año.md": "one" };

async function backedUp(name = "Clase de 3º"): Promise<Agent> {
  const agent = await hub.addAgent(name, files);
  await hub.addPlace();
  await hub.until((view) => view.state === "safe");
  return agent;
}

test("finds the agents of a backup with their dates, from the folder or the backup itself", async () => {
  const agent = await backedUp();
  const found = await find();
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ key: "Clase de 3º", agentId: agent.id, name: "Clase de 3º" });
  expect(found[0]?.copiedAt).not.toBeNull();
  expect(found[0]?.days).toHaveLength(1);
  expect(await find(hub.backup)).toEqual(found);
  expect(await find(root)).toEqual([]);
  expect(await find(join(root, "nowhere"))).toEqual([]);
});

test("a new computer gets the agent back, and goes on in the same copy", async () => {
  const old = await backedUp();
  await hub.app.stop();
  await rm(join(root, "home"), { recursive: true });
  await rm(old.folder, { recursive: true });
  hub = await startHub(root);
  const parent = join(root, "new computer", "Agents");
  const ended = await restore("Clase de 3º", { kind: "new", parent });
  expect(ended).toMatchObject({ state: "done", problem: null, skipped: [], safetyCopy: null });
  const [agent] = await agents();
  expect(agent).toMatchObject({ id: ended.agentId!, name: "Clase de 3º", trust: "ask", color: old.color });
  expect(agent?.folder).toBe(join(parent, "Clase de 3º"));
  expect(await read(agent!.folder)).toMatchObject(files);
  expect(await readdir(parent)).toEqual(["Clase de 3º"]);
  await hub.addPlace();
  await hub.until((view) => view.state === "safe");
  expect((await readdir(hub.backup)).sort()).toEqual([".agent-hub", "Clase de 3º", "history"]);
});

test("a restore beside the agent that still exists makes a second agent with its own copy", async () => {
  const agent = await backedUp();
  const ended = await restore("Clase de 3º", { kind: "new", parent: dirname(agent.folder) });
  expect(ended.state).toBe("done");
  expect(await agents()).toHaveLength(2);
  // The state can still be the one from before the new agent counted.
  await hub.until(
    async (view) => view.state === "safe" && (await readdir(hub.backup)).includes("Clase de 3º (2)"),
  );
  expect((await find()).map((copy) => copy.agentId)).toContain(agent.id);
});

test("a restore over an agent brings the old files back and keeps what it replaces", async () => {
  const agent = await backedUp();
  const today = (await find())[0]!.days[0]!;
  await put(agent.folder, { "memory/año.md": "ruined", "extra.md": "x", ".git/HEAD": "mine" });
  await hub.until(async (view) => {
    if (view.state !== "safe") return false;
    return (await read(join(hub.backup, "Clase de 3º")))["extra.md"] === "x";
  });
  const ended = await restore("Clase de 3º", { kind: "over", agentId: agent.id }, today);
  expect(ended).toMatchObject({ state: "done", agentId: agent.id, skipped: [] });
  const now = await read(agent.folder);
  expect(now["memory/año.md"]).toBe("one");
  expect(now["extra.md"]).toBeUndefined();
  // What a backup leaves out stays where it is.
  expect(await Bun.file(join(agent.folder, ".git", "HEAD")).text()).toBe("mine");
  const safety = ended.safetyCopy!;
  expect(basename(safety)).toMatch(/ \(before \d{4}-\d\d-\d\d\)$/);
  expect(await read(safety)).toMatchObject({ "memory/año.md": "ruined", "extra.md": "x" });
  expect((await readdir(dirname(agent.folder))).filter((name) => name.startsWith("."))).toEqual([]);
  // The live copy follows.
  await hub.until(async () => (await read(join(hub.backup, "Clase de 3º")))["memory/año.md"] === "one");
});

test("a day that holds the same as the newest copy says so, and an earlier copy of today does not", async () => {
  const agent = await backedUp();
  const [first] = await find();
  expect(first?.sameAsNewest).toBe(first!.days[0]);
  await put(agent.folder, { "extra.md": "x" });
  await hub.until(async () => (await read(join(hub.backup, "Clase de 3º")))["extra.md"] === "x");
  await hub.until((view) => view.state === "safe");
  const [later] = await find();
  expect(later?.days).toEqual(first!.days);
  expect(later?.sameAsNewest).toBeNull();
});

test("the folder with what an agent had before speaks the person's language", () => {
  const day = "2026-12-22";
  expect(safetyName("Clase", day, "en")).toBe("Clase (before 2026-12-22)");
  expect(safetyName("Clase", day, "es")).toBe("Clase (antes del 2026-12-22)");
  expect(safetyName("Clase", day, "ca")).toBe("Clase (abans del 2026-12-22)");
});

test("an agent whose folder is gone comes back in its place", async () => {
  const agent = await backedUp();
  await rm(agent.folder, { recursive: true });
  const ended = await restore("Clase de 3º", { kind: "over", agentId: agent.id });
  expect(ended).toMatchObject({ state: "done", safetyCopy: null });
  expect(await read(agent.folder)).toMatchObject(files);
  await hub.until((view) => view.state === "safe");
});

test("a damaged daily copy changes nothing", async () => {
  const agent = await backedUp();
  const day = "2026-01-02";
  await writeFile(join(rootOf(hub.place), "history", "Clase de 3º", `${day}.zip`), "broken");
  const ended = await restore("Clase de 3º", { kind: "over", agentId: agent.id }, day);
  expect(ended).toMatchObject({ state: "failed", problem: "damaged", agentId: null });
  expect(await read(agent.folder)).toMatchObject(files);
  expect(await readdir(dirname(agent.folder))).toEqual([basename(agent.folder)]);
});

test("refuses to restore into a backup, and what is not there", async () => {
  await backedUp();
  const inside = await restore("Clase de 3º", { kind: "new", parent: hub.backup });
  expect(inside).toMatchObject({ state: "failed", problem: "bad-parent" });
  const source = { kind: "folder", path: hub.place };
  const to = { kind: "new", parent: root };
  const ask = async (body: object): Promise<number> =>
    (await hub.call("POST", "/api/backups/restore", { source, day: null, to, ...body })).status;
  expect(await ask({ key: "Nobody" })).toBe(404);
  expect(await ask({ key: "../agents" })).toBe(404);
  expect(await ask({ key: "Clase de 3º", day: "2020-01-01" })).toBe(404);
  expect(await ask({ key: "Clase de 3º", to: { kind: "over", agentId: "none" } })).toBe(404);
});

test("a copy whose record is lost can still come back", async () => {
  await mkdir(join(hub.backup, "history", "Vieja"), { recursive: true });
  await put(join(hub.backup, "Vieja"), files);
  await zipFolder(join(hub.backup, "Vieja"), join(hub.backup, "history", "Vieja", "2026-01-02.zip"));
  expect(await find()).toMatchObject([{ key: "Vieja", name: "Vieja", agentId: null, days: ["2026-01-02"] }]);
  const ended = await restore("Vieja", { kind: "new", parent: join(root, "agents") }, "2026-01-02");
  expect(ended.state).toBe("done");
  expect(await read(join(root, "agents", "Vieja"))).toMatchObject(files);
});

test("a daily copy with one changed byte is damaged, and changes nothing", async () => {
  // A picture is stored as it is, so the zip itself still reads well.
  const agent = await backedUp();
  await put(agent.folder, { "foto.png": "a picture of the class" });
  const zip = join(rootOf(hub.place), "history", "Clase de 3º", "2026-01-02.zip");
  await zipFolder(agent.folder, zip);
  const bytes = await readFile(zip, "latin1");
  await writeFile(zip, bytes.replace("a picture of the class", "a picture of the glass"), "latin1");
  const ended = await restore("Clase de 3º", { kind: "over", agentId: agent.id }, "2026-01-02");
  expect(ended).toMatchObject({ state: "failed", problem: "damaged", safetyCopy: null });
  expect((await read(agent.folder))["foto.png"]).toBe("a picture of the class");
});

test("a new agent never goes inside the backup it comes from, also with no places set up", async () => {
  const old = await backedUp();
  await hub.app.stop();
  await rm(join(root, "home"), { recursive: true });
  await rm(old.folder, { recursive: true });
  hub = await startHub(root);
  const ended = await restore("Clase de 3º", { kind: "new", parent: join(hub.backup, "Clase de 3º", "new") });
  expect(ended).toMatchObject({ state: "failed", problem: "bad-parent" });
  expect(await read(join(hub.backup, "Clase de 3º"))).toMatchObject(files);
  expect(await readdir(join(hub.backup, "Clase de 3º"))).not.toContain("new");
});

test("a restore over an agent waits for a chat that works, and an update waits for the restore", async () => {
  await hub.app.stop();
  hub = await startHub(join(root, "second"), {}, [chats, engines]);
  const agent = await backedUp();
  const id = crypto.randomUUID();
  const message = { id: crypto.randomUUID(), text: "approval", newChatFor: agent.id };
  await hub.call("POST", `/api/chats/${id}/messages`, message);
  while (hub.app.services.activity.state() !== "needs_you") await Bun.sleep(5);
  const body = {
    source: { kind: "folder", path: hub.place },
    key: "Clase de 3º",
    day: null,
    to: { kind: "over", agentId: agent.id },
  };
  const refused = await hub.call("POST", "/api/backups/restore", body);
  expect(refused.status).toBe(409);
  expect(((await refused.json()) as { error: string }).error).toBe("working");
  await hub.call("POST", `/api/chats/${id}/stop`, {});
  while (!hub.app.services.activity.isIdle()) await Bun.sleep(5);
  await hub.call("POST", "/api/backups/restore", body);
  expect(hub.app.services.activity.isIdle()).toBe(false);
  while ((await status()).state === "running") await Bun.sleep(10);
  await Bun.sleep(10);
  expect(hub.app.services.activity.isIdle()).toBe(true);
});

test("the person can stop a restore before it changes anything", async () => {
  const many = Object.fromEntries(Array.from({ length: 400 }, (_, index) => [`${String(index)}.md`, "x"]));
  const agent = await hub.addAgent("Grande", many);
  await hub.addPlace();
  await hub.until((view) => view.state === "safe");
  const source = { kind: "folder", path: hub.place };
  const to = { kind: "over", agentId: agent.id };
  const begun = await hub.call("POST", "/api/backups/restore", { source, key: "Grande", day: null, to });
  expect(((await begun.json()) as RestoreStatus).canCancel).toBe(true);
  const stopped = RestoreStatus.parse(await (await hub.call("DELETE", "/api/backups/restore")).json());
  expect(stopped.state).toBe("idle");
  expect(Object.keys(await read(agent.folder)).length).toBeGreaterThanOrEqual(400);
  expect(await readdir(dirname(agent.folder))).toEqual([basename(agent.folder)]);
}, 30_000);

test("a restore that the computer cut off is put back at the next start", async () => {
  const agent = await backedUp();
  await hub.app.stop();
  // As a power cut leaves it: the safety copy is whole, and the agent holds a mix.
  const safetyCopy = `${agent.folder} (before 2026-12-21)`;
  await put(safetyCopy, { "AGENTS.md": "mine", "memory/año.md": "mine too" });
  await rm(join(agent.folder, "memory"), { recursive: true });
  await writeFile(join(agent.folder, "AGENTS.md"), "restored");
  await mkdir(join(dirname(agent.folder), `${stagePrefix}1234`));
  // The work of another computer that shares this cloud folder.
  const other = join(dirname(agent.folder), ".agent-hub-restore-other-1234");
  await mkdir(other);
  await writeFile(
    join(root, "home", "state", "backups.replacing.json"),
    JSON.stringify({ agentId: agent.id, name: agent.name, safetyCopy }),
  );
  hub = await startHub(root);
  await hub.until(async () => (await status()).state === "failed");
  expect(await status()).toMatchObject({ problem: "interrupted", halfDone: false, safetyCopy: null });
  expect(await read(agent.folder)).toEqual({ "AGENTS.md": "mine", "memory/año.md": "mine too" });
  expect((await readdir(dirname(agent.folder))).sort()).toEqual([basename(other), basename(agent.folder)]);
  await hub.until(async () => (await read(join(hub.backup, "Clase de 3º")))["memory/año.md"] === "mine too");
});

test("an agent that stays half restored keeps its good copy", async () => {
  const agent = await backedUp();
  await hub.app.stop();
  await rm(join(agent.folder, "memory"), { recursive: true });
  await writeFile(
    join(root, "home", "state", "backups.replacing.json"),
    JSON.stringify({ agentId: agent.id, name: agent.name, safetyCopy: join(root, "gone") }),
  );
  hub = await startHub(root);
  const view = await hub.until(
    (now) => now.agents[0]?.problem === "half-restored" && now.state === "problem",
  );
  expect(view.agents[0]?.backup).toBe(true);
  // What the person does in the folder from now on stays: no later start puts the old files back.
  const record = join(root, "home", "state", "backups.replacing.json");
  expect(JSON.parse(await readFile(record, "utf8"))).toMatchObject({ givenUp: true });
  await hub.call("POST", "/api/backups/now", {});
  await Bun.sleep(200);
  expect(await read(join(hub.backup, "Clase de 3º"))).toMatchObject(files);
  // A restore that ends well clears it.
  expect((await restore("Clase de 3º", { kind: "over", agentId: agent.id })).state).toBe("done");
  await hub.until((now) => now.state === "safe");
  expect(await read(agent.folder)).toMatchObject(files);
});

test("a start never puts old files over the work that came after a restore that failed", async () => {
  const agent = await backedUp();
  await hub.app.stop();
  const safetyCopy = `${agent.folder} (before 2026-12-21)`;
  await put(safetyCopy, { "AGENTS.md": "old" });
  await writeFile(join(agent.folder, "work of days.md"), "new");
  await writeFile(
    join(root, "home", "state", "backups.replacing.json"),
    JSON.stringify({ agentId: agent.id, name: agent.name, safetyCopy, givenUp: true }),
  );
  hub = await startHub(root);
  await hub.until(async () => (await status()).state === "failed");
  expect(await status()).toMatchObject({ halfDone: true, safetyCopy });
  expect(await read(agent.folder)).toEqual({ ...files, "work of days.md": "new" });
  expect(await read(safetyCopy)).toEqual({ "AGENTS.md": "old" });
});

test("a power cut in a second try leaves the agent marked, with its first safety copy", async () => {
  const agent = await backedUp();
  await hub.app.stop();
  const first = `${agent.folder} (before 2026-12-21)`;
  const second = `${first} 2`;
  await put(first, { "AGENTS.md": "mine" });
  await put(second, { "AGENTS.md": "a mix" });
  const record = { agentId: agent.id, name: agent.name, safetyCopy: first, givenUp: true };
  await writeFile(
    join(root, "home", "state", "backups.replacing.json"),
    JSON.stringify({ ...record, safetyCopy: second, givenUp: false, earlier: record }),
  );
  hub = await startHub(root);
  await hub.until(async () => (await status()).state === "failed");
  expect(await status()).toMatchObject({ halfDone: true, safetyCopy: first });
  expect(await read(agent.folder)).toEqual({ "AGENTS.md": "a mix" });
  expect((await hub.view()).agents[0]?.problem).toBe("half-restored");
});

test("a restore of another agent leaves the mark of the first one", async () => {
  const agent = await backedUp();
  const other = await hub.addAgent("Otra", { "AGENTS.md": "other" });
  await hub.until((view) => view.state === "safe" && view.agents.length === 2);
  await hub.app.stop();
  const record = { agentId: agent.id, name: agent.name, safetyCopy: join(root, "gone"), givenUp: true };
  await writeFile(join(root, "home", "state", "backups.replacing.json"), JSON.stringify(record));
  hub = await startHub(root);
  await hub.until((view) => view.agents.some((each) => each.problem === "half-restored"));
  expect((await restore("Otra", { kind: "over", agentId: other.id })).state).toBe("done");
  expect((await hub.view()).agents.find((each) => each.id === agent.id)?.problem).toBe("half-restored");
});

// The system refuses nothing to the root user, and Windows has no such permissions.
test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "a second try that fails keeps the agent marked, with its first safety copy",
  async () => {
    const agent = await backedUp();
    await hub.app.stop();
    const safetyCopy = `${agent.folder} (before 2026-12-21)`;
    await put(safetyCopy, { "AGENTS.md": "mine" });
    await writeFile(join(agent.folder, "memory", "año.md"), "a mix");
    const record = { agentId: agent.id, name: agent.name, safetyCopy, givenUp: true };
    const recordFile = join(root, "home", "state", "backups.replacing.json");
    await writeFile(recordFile, JSON.stringify(record));
    hub = await startHub(root);
    await chmod(join(agent.folder, "memory"), 0o555);
    try {
      const ended = await restore("Clase de 3º", { kind: "over", agentId: agent.id });
      expect(ended).toMatchObject({ state: "failed", halfDone: true, safetyCopy });
      expect(JSON.parse(await readFile(recordFile, "utf8"))).toEqual({ ...record, earlier: null });
      expect((await hub.view()).agents[0]?.problem).toBe("half-restored");
    } finally {
      await chmod(join(agent.folder, "memory"), 0o755);
    }
  },
);

test("an agent whose folder cannot be read keeps what is there", async () => {
  const agent = await backedUp();
  // Any failure to read the folder, but one that is gone, stops the restore.
  await rm(agent.folder, { recursive: true });
  await writeFile(agent.folder, "not a folder");
  const end = await restore("Clase de 3º", { kind: "over", agentId: agent.id });
  expect(end.state).toBe("failed");
  expect(await readFile(agent.folder, "utf8")).toBe("not a folder");
});

test("a message during a restore waits, and its turn starts after it", async () => {
  await hub.app.stop();
  hub = await startHub(join(root, "second"), {}, [chats, engines]);
  const many = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`f${String(index)}`, "x"]));
  const agent = await hub.addAgent("Clase", { ...files, ...many });
  await hub.addPlace();
  await hub.until((view) => view.state === "safe");
  const source = { kind: "folder", path: hub.place };
  const to = { kind: "over", agentId: agent.id };
  await hub.call("POST", "/api/backups/restore", { source, key: "Clase", day: null, to });
  const id = crypto.randomUUID();
  const message = { id: crypto.randomUUID(), text: "hello", newChatFor: agent.id };
  expect((await hub.call("POST", `/api/chats/${id}/messages`, message)).status).toBeLessThan(300);
  const chat = async (): Promise<Chat> =>
    ChatSnapshot.parse(await (await hub.call("GET", `/api/chats/${id}`)).json()).chat;
  for (;;) {
    // The chat first: the restore may end between the two answers.
    const { blocks } = (await chat()).turns.at(-1)!;
    if ((await status()).state !== "running") break;
    expect(blocks).toEqual([]);
    await Bun.sleep(5);
  }
  expect((await status()).state).toBe("done");
  while ((await chat()).turns.at(-1)?.state !== "done") await Bun.sleep(5);
}, 20_000); // Many files: the disk of a Windows runner can be slow.

test("other work, such as an AI that is being set up, does not stop a restore over an agent", async () => {
  const agent = await backedUp();
  const undo = hub.app.services.activity.mark("working");
  expect((await restore("Clase de 3º", { kind: "over", agentId: agent.id })).state).toBe("done");
  undo();
});
