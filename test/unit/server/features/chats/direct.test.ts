// The chats with the AI and no agent.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { chatNotice } from "../../../../../src/server/features/chats/notices.ts";
import { AgentDetail, directId } from "../../../../../src/shared/agents.ts";
import { ChatList, ChatSnapshot, UploadedFile } from "../../../../../src/shared/chats.ts";
import { until } from "./harness.ts";

let home = "";
let app: RunningApp;
const start = (): Promise<RunningApp> =>
  startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake", AGENTHUB_TAILSCALE: "fake" },
  });
const call = (method: string, path: string, body?: unknown): Promise<Response> =>
  fetch(`${app.url}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const detail = async (): Promise<AgentDetail> =>
  AgentDetail.parse(await (await call("GET", `/api/agents/${directId}`)).json());
const state = async (id: string): Promise<string | undefined> =>
  ChatSnapshot.parse(await (await call("GET", `/api/chats/${id}`)).json()).chat.turns.at(-1)?.state;
const say = async (id: string): Promise<void> => {
  const message = { id: crypto.randomUUID(), text: "Why is the sky blue?", newChatFor: directId };
  expect((await call("POST", `/api/chats/${id}/messages`, message)).status).toBeLessThan(300);
  await until(async () => (await state(id)) === "done");
};

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-direct-"));
  app = await start();
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("a chat works with no agent, and is there after a new start", async () => {
  const id = crypto.randomUUID();
  await say(id);
  expect(await (await call("GET", "/api/agents")).json()).toEqual([]);
  await app.stop();
  app = await start();
  const { chats } = ChatList.parse(await (await call("GET", "/api/chats")).json());
  expect(chats).toMatchObject([{ id, agentId: directId }]);
});

test("the chats stay when the list of agents changes", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agenthub-direct-agent-"));
  await call("POST", "/api/agents/add", { folder });
  await Bun.sleep(20);
  const { chats } = ChatList.parse(await (await call("GET", "/api/chats")).json());
  expect(chats).toHaveLength(1);
  await rm(folder, { recursive: true, force: true });
});

test("its folder comes back, keeps the instructions of the person, and takes a file", async () => {
  const { agent } = await detail();
  await rm(agent.folder, { recursive: true });
  await say(crypto.randomUUID());
  expect(await readFile(join(agent.folder, "CLAUDE.md"), "utf8")).toBe("@AGENTS.md\n");
  await writeFile(join(agent.folder, "AGENTS.md"), "mine");
  const sent = await fetch(`${app.url}/api/agents/${directId}/attachments?name=a.txt`, {
    method: "POST",
    body: "hello",
  });
  const { path } = UploadedFile.parse(await sent.json());
  const file = await call("GET", `/api/agents/${directId}/file?path=${encodeURIComponent(path)}`);
  expect(await file.text()).toBe("hello");
  expect(await readFile(join(agent.folder, "AGENTS.md"), "utf8")).toBe("mine");
});

test("nobody changes or removes it as an agent", async () => {
  expect((await call("PATCH", `/api/agents/${directId}`, { trust: "full" })).status).toBe(404);
  expect((await call("DELETE", `/api/agents/${directId}`)).status).toBe(404);
});

test("a notification opens the chat at its own address", async () => {
  const { chats } = ChatList.parse(await (await call("GET", "/api/chats")).json());
  const { agent } = await detail();
  expect(chatNotice(agent, chats[0]!, "finished").url).toBe(`/chat/${chats[0]!.id}`);
});
