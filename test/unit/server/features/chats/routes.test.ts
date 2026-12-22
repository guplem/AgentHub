import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { Agent } from "../../../../../src/shared/agents.ts";
import { applyChange, chatUpdated } from "../../../../../src/shared/chat-changes.ts";
import {
  ChatList,
  ChatSnapshot,
  FoundChats,
  UploadedFile,
  type Chat,
} from "../../../../../src/shared/chats.ts";
import { readEvent, type EventEnvelope } from "../../../../../src/shared/events.ts";
import { until } from "./harness.ts";

let home = "";
let app: RunningApp;
let agent: Agent;

const start = (): Promise<RunningApp> =>
  startApp({
    env: { AGENTHUB_HOME: home, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake", AGENTHUB_TAILSCALE: "fake" },
  });

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${app.url}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const snapshot = async (id: string): Promise<ChatSnapshot> =>
  ChatSnapshot.parse(await (await call("GET", `/api/chats/${id}`)).json());
const chat = async (id: string): Promise<Chat> => (await snapshot(id)).chat;
const say = (id: string, message: string, text: string): Promise<Response> =>
  call("POST", `/api/chats/${id}/messages`, { id: message, text, newChatFor: agent.id });
const openAsk = async (id: string): Promise<string> => {
  let ask = "";
  await until(async () => {
    const block = (await chat(id)).turns
      .at(-1)
      ?.blocks.find((each) => (each.t === "approval" || each.t === "questions") && each.outcome === null);
    ask = block?.id ?? "";
    return ask !== "";
  });
  return ask;
};
const done = (id: string): Promise<void> =>
  until(async () => (await chat(id)).turns.at(-1)?.state === "done");

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-chat-routes-"));
  await mkdir(join(home, "Class"));
  app = await start();
  agent = Agent.parse(await (await call("POST", "/api/agents/add", { folder: join(home, "Class") })).json());
});
afterAll(async () => {
  await app.stop();
  await rm(home, { recursive: true, force: true });
});

test("a chat with a step and an answer, kept in its own file", async () => {
  expect((await say("chat-plain", "message-1", "Use a tool")).status).toBe(204);
  await done("chat-plain");
  const turn = (await chat("chat-plain")).turns[0];
  expect(turn?.blocks.map((block) => block.t)).toEqual(["step", "text"]);
  const list = ChatList.parse(await (await call("GET", "/api/chats")).json());
  expect(list.chats).toMatchObject([{ id: "chat-plain", title: "Use a tool", unread: true }]);
  await until(async () => {
    const kept = JSON.parse(await readFile(join(home, "state", "chats", "chat-plain.json"), "utf8")) as Chat;
    return kept.turns[0]?.state === "done";
  });
});

test("a page that reads the chat in the middle and hears the events ends with the same chat", async () => {
  const heard: EventEnvelope[] = [];
  const undo = app.services.bus.subscribe((envelope) => heard.push(envelope));
  await say("chat-event", "message-1", "tool notice question");
  const ask = await openAsk("chat-event");
  const middle = await snapshot("chat-event");
  await call("POST", `/api/chats/chat-event/asks/${ask}`, {
    answer: "answers",
    answers: [{ selected: [0] }],
  });
  await done("chat-event");
  undo();
  let page = middle.chat;
  for (const envelope of heard) {
    const update = readEvent(chatUpdated, envelope);
    if (update !== null && envelope.seq > middle.seq) page = applyChange(page, update.change);
  }
  expect(page).toEqual(await chat("chat-event"));
});

test("'Do not ask again' is kept for the agent, and asks no more", async () => {
  await say("chat-allow", "message-1", "approval");
  const ask = await openAsk("chat-allow");
  const answer = { answer: "allow", remember: true };
  expect((await call("POST", `/api/chats/chat-allow/asks/${ask}`, answer)).status).toBe(204);
  const late = await call("POST", `/api/chats/chat-allow/asks/${ask}`, { answer: "deny" });
  expect(late.status).toBe(409);
  expect(await late.json()).toMatchObject({ error: "already-answered" });
  await done("chat-allow");
  await say("chat-allow", "message-2", "approval");
  await until(async () => (await chat("chat-allow")).turns[1]?.state === "done");
  expect((await chat("chat-allow")).turns[1]?.blocks.map((block) => block.t)).toEqual(["text"]);
});

test("after a stop, a message that waits can be taken back, sent, and found", async () => {
  await say("chat-queue", "message-1", "question");
  await openAsk("chat-queue");
  await say("chat-queue", "message-2", "Second thought");
  await say("chat-queue", "message-3", "Third thought");
  expect((await call("DELETE", "/api/chats/chat-queue/queue/message-2")).status).toBe(204);
  expect((await call("DELETE", "/api/chats/chat-queue/queue/message-2")).status).toBe(409);
  await call("POST", "/api/chats/chat-queue/stop", {});
  await until(async () => (await chat("chat-queue")).turns.at(-1)?.state === "stopped");
  expect((await chat("chat-queue")).queue.map((message) => message.text)).toEqual(["Third thought"]);
  expect((await call("POST", "/api/chats/chat-queue/queue", {})).status).toBe(204);
  await done("chat-queue");
  const found = await call("GET", `/api/agents/${agent.id}/chats/search?text=THIRD`);
  expect(FoundChats.parse(await found.json())).toEqual({ ids: ["chat-queue"] });
});

test("wrong requests get a clear answer", async () => {
  expect((await say("chat-empty", "message-1", "  ")).status).toBe(400);
  expect((await say("..%2Fagents", "message-1", "Hello")).status).toBe(400);
  expect((await call("GET", "/api/chats/chat-nobody")).status).toBe(404);
  const nobody = await call("POST", "/api/chats/chat-none/messages", { id: "message-1", text: "Hi" });
  expect(nobody.status).toBe(404);
});

test("a chat can be renamed, seen and deleted", async () => {
  expect((await call("PATCH", "/api/chats/chat-plain", { title: "  Rome \n quiz " })).status).toBe(204);
  const now = await chat("chat-plain");
  expect(now.title).toBe("Rome quiz");
  await call("POST", "/api/chats/chat-plain/seen", { news: now.news });
  expect((await chat("chat-plain")).seen).toBe(now.news);
  expect((await call("DELETE", "/api/chats/chat-plain")).status).toBe(204);
  expect((await call("GET", "/api/chats/chat-plain")).status).toBe(404);
});

test("an attached file goes inside the agent's folder", async () => {
  const response = await fetch(
    `${app.url}/api/agents/${agent.id}/attachments?name=${encodeURIComponent("../Menú.txt")}`,
    {
      method: "POST",
      body: "lentils",
    },
  );
  const { path } = UploadedFile.parse(await response.json());
  expect(path).toBe("attachments/Menú.txt");
  expect(await readFile(join(home, "Class", path), "utf8")).toBe("lentils");
});

test("a restart in the middle of a turn leaves a chat that can go on", async () => {
  await say("chat-restart", "message-1", "question");
  await openAsk("chat-restart");
  expect(app.services.activity.state()).toBe("needs_you");
  await app.stop();
  app = await start();
  const turn = (await chat("chat-restart")).turns[0];
  expect(turn).toMatchObject({ state: "failed", failure: { kind: "interrupted" } });
  expect(app.services.activity.isIdle()).toBe(true);
  await call("POST", "/api/chats/chat-restart/retry", { turnId: turn?.id });
  await call("POST", `/api/chats/chat-restart/asks/${await openAsk("chat-restart")}`, { answer: "skip" });
  await done("chat-restart");
  expect(app.services.activity.isIdle()).toBe(true);
});
