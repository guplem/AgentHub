import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ChatChange } from "../../../../../src/shared/chat-changes.ts";
import { SendMessageBody } from "../../../../../src/shared/chats.ts";
import type { ApprovalRequest } from "../../../../../src/shared/engine-port.ts";
import { recoverChat } from "../../../../../src/server/features/chats/recover.ts";
import { chatA, chatB, handEngine, harness, pageCopy, until, type Harness } from "./harness.ts";

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(async () => {
  await h.cleanUp();
});

const turn = async (index: number): Promise<Harness["engine"]["turns"][number]> => {
  await until(() => h.engine.turns.length > index);
  const found = h.engine.turns[index];
  if (found === undefined) throw new Error("no turn");
  return found;
};
const idle = (id = chatA): Promise<void> =>
  until(async () => (await h.chat(id)).turns.every((each) => each.state !== "running"));
const texts = async (id = chatA): Promise<string[][]> =>
  (await h.chat(id)).turns.map((each) => each.messages.map((message) => message.text));
const approval: ApprovalRequest = {
  requestId: "r1",
  toolName: "Write",
  summary: "Write to Documents/exam.pdf",
  actionKind: "write-outside",
};
const question = {
  question: "How long?",
  header: "Length",
  options: [
    { label: "Short", description: "" },
    { label: "Long", description: "" },
  ],
  multiSelect: false,
};
const refusal = (work: Promise<unknown>): Promise<string> =>
  work.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
const openAsk = async (id = chatA): Promise<string> => {
  let ask = "";
  await until(async () => {
    const block = (await h.chat(id)).turns
      .at(-1)
      ?.blocks.find((each) => (each.t === "approval" || each.t === "questions") && each.outcome === null);
    ask = block?.id ?? "";
    return ask !== "";
  });
  return ask;
};

test("a first message makes the chat, runs a turn in the agent's folder, and keeps the answer", async () => {
  await h.send(chatA, "message-1", "Make an exercise\nabout Rome", true);
  const running = await turn(0);
  expect(running.request).toMatchObject({
    agentFolder: h.agent.folder,
    history: { kind: "new" },
    prompt: "Make an exercise\nabout Rome",
    fullTrust: false,
  });
  expect((await h.chats.list()).chats).toMatchObject([
    { id: chatA, agentId: "agent-1", title: "Make an exercise", state: "working", unread: false },
  ]);
  running.finish("Here it is.");
  await idle();
  const chat = await h.chat(chatA);
  expect(chat.turns[0]).toMatchObject({ state: "done", blocks: [{ t: "text", text: "Here it is." }] });
  expect(chat).toMatchObject({ engine: "claude-code", engineSessionId: "claude-code-0" });
  expect((await h.chats.list()).chats[0]).toMatchObject({ state: "idle", unread: true });
});

test("the next turn continues the engine's own conversation", async () => {
  await h.send(chatA, "message-1", "One", true);
  (await turn(0)).finish();
  await idle();
  await h.send(chatA, "message-2", "Two");
  expect((await turn(1)).request).toMatchObject({
    history: { kind: "continue", engineSessionId: "claude-code-0" },
    prompt: "Two",
  });
});

test("messages sent during a turn wait, and join one next turn", async () => {
  await h.send(chatA, "message-1", "One", true);
  const first = await turn(0);
  await h.send(chatA, "message-2", "Two");
  await h.send(chatA, "message-3", "Three");
  expect((await h.chat(chatA)).queue.map((message) => message.text)).toEqual(["Two", "Three"]);
  expect(h.engine.turns).toHaveLength(1);
  first.finish();
  expect((await turn(1)).request.prompt).toBe("Two\n\nThree");
  expect(await texts()).toEqual([["One"], ["Two", "Three"]]);
  expect((await h.chat(chatA)).queue).toEqual([]);
  expect(h.marks.working).toBe(1);
});

test("a message that comes twice runs once, while it waits, while it runs and after", async () => {
  await Promise.all([h.send(chatA, "message-1", "One", true), h.send(chatA, "message-1", "One", true)]);
  const first = await turn(0);
  await h.send(chatA, "message-2", "Two");
  await h.send(chatA, "message-2", "Two");
  await h.send(chatA, "message-1", "One");
  first.finish();
  (await turn(1)).finish();
  await idle();
  await h.send(chatA, "message-2", "Two");
  expect(await texts()).toEqual([["One"], ["Two"]]);
});

test("two chats run at the same time", async () => {
  await h.send(chatA, "message-1", "One", true);
  await h.send(chatB, "message-2", "Two", true);
  await turn(1);
  expect(h.marks.working).toBe(2);
  (await turn(1)).finish();
  await idle(chatB);
  expect((await h.chat(chatA)).turns[0]?.state).toBe("running");
});

test("stop ends the turn, keeps its text, and is no news; what waited stays", async () => {
  await h.send(chatA, "message-1", "One", true);
  const first = await turn(0);
  first.send({ kind: "session_started", engineSessionId: "s1" });
  first.send({ kind: "text_delta", text: "Let me " });
  first.send({ kind: "tool_started", toolUseId: "t", name: "Read", summary: "Reads notes.md" });
  await until(async () => (await h.chat(chatA)).turns[0]?.blocks.length === 2);
  await h.chats.stop(chatA);
  await idle();
  const chat = await h.chat(chatA);
  expect(chat.turns[0]).toMatchObject({
    state: "stopped",
    failure: null,
    blocks: [
      { t: "text", text: "Let me " },
      { t: "step", state: "stopped" },
    ],
  });
  expect((await h.chats.list()).chats[0]?.unread).toBe(false);
  expect(h.marks.working).toBe(0);
  await h.send(chatA, "message-2", "Two");
  const second = await turn(1);
  expect(second.request.history).toEqual({ kind: "continue", engineSessionId: "s1" });
  await h.send(chatA, "message-3", "Three");
  await h.chats.stop(chatA);
  await idle();
  // Nothing starts by itself after a stop.
  expect(h.engine.turns).toHaveLength(2);
  expect((await h.chat(chatA)).queue.map((message) => message.text)).toEqual(["Three"]);
  // Also not after a restart.
  expect(recoverChat(await h.chat(chatA), "", () => "")).toBeNull();
  await h.chats.sendWaiting(chatA);
  // The AI may never have heard "Two", so it comes again.
  expect((await turn(2)).request.prompt).toBe("Two\n\nThree");
  expect((await h.chat(chatA)).queue).toEqual([]);
  await h.chats.sendWaiting(chatA);
  expect(h.engine.turns).toHaveLength(3);
});

test("a message sent right after a stop runs, also while the turn still ends", async () => {
  await h.send(chatA, "message-1", "One", true);
  await turn(0);
  await h.send(chatA, "message-2", "Two");
  const stopped = h.chats.stop(chatA);
  const sent = h.send(chatA, "message-3", "Do this instead");
  await Promise.all([stopped, sent]);
  expect((await turn(1)).request.prompt).toContain("Two\n\nDo this instead");
});

test("a stop while the answer is complete and only its files are looked at also starts nothing", async () => {
  await h.send(chatA, "message-1", "One", true);
  const first = await turn(0);
  await h.send(chatA, "message-2", "Two");
  first.send({ kind: "session_started", engineSessionId: "s1" });
  first.send({ kind: "text", text: "Done.", messageId: "m" });
  await until(async () => (await h.chat(chatA)).turns[0]?.blocks.length === 1);
  // The new id of the conversation is told after the engine's end, just before the look at the folder.
  const push = h.changes.push.bind(h.changes);
  let stopped = false;
  h.changes.push = (...each) => {
    if (each.some(({ change }) => change.t === "fields" && change.fields.engineSessionId === "s2")) {
      stopped = true;
      void h.chats.stop(chatA);
    }
    return push(...each);
  };
  first.send({ kind: "turn_finished", engineSessionId: "s2", usage: null });
  await idle();
  expect(stopped).toBe(true);
  expect(h.engine.turns).toHaveLength(1);
  expect((await h.chat(chatA)).queue).toHaveLength(1);
});

test("a message that waits can be taken back, and one that runs cannot", async () => {
  await h.send(chatA, "message-1", "One", true);
  const first = await turn(0);
  await h.send(chatA, "message-2", "Two");
  await h.send(chatA, "message-3", "Three");
  await h.chats.takeBack(chatA, "message-2");
  expect((await h.chat(chatA)).queue.map((message) => message.text)).toEqual(["Three"]);
  expect(await refusal(h.chats.takeBack(chatA, "message-1"))).toContain("not-now");
  // A late copy of the same message, from a bad connection, does not bring it back.
  await h.send(chatA, "message-2", "Two");
  first.finish();
  expect((await turn(1)).request.prompt).toBe("Three");
});

test("a chat is found by its name and by what was said in it", async () => {
  await h.send(chatA, "message-1", "Prepara la excursión", true);
  (await turn(0)).finish("The **Roman** ruins are near.");
  await idle();
  await h.send(chatB, "message-2", "Letter", true);
  (await turn(1)).finish("Dear parents.");
  await idle(chatB);
  const found = (words: string): Promise<string[]> => h.chats.search("agent-1", words);
  expect(await found("EXCURSION")).toEqual([chatA]);
  expect(await found("ruins roman")).toEqual([chatA]);
  expect(await found("parents")).toEqual([chatB]);
  await h.send(chatB, "message-3", "Ask me");
  void (await turn(2)).request.askQuestions([question]);
  await h.chats.answer(chatB, await openAsk(chatB), {
    answer: "answers",
    answers: [{ selected: [], other: "On a bicycle" }],
  });
  expect(await found("bicycle")).toEqual([chatB]);
  expect(await found("nothing like it")).toEqual([]);
  expect(await found("  ")).toEqual([]);
  expect(await h.chats.search("another", "parents")).toEqual([]);
});

test("a stop before the engine starts also ends the turn", async () => {
  await h.cleanUp();
  let release = (): void => undefined;
  const engine = handEngine();
  h = await harness({
    engineFor: async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return engine;
    },
  });
  await h.send(chatA, "message-1", "One", true);
  await h.chats.stop(chatA);
  await until(() => {
    release();
    return true;
  });
  await idle();
  expect((await h.chat(chatA)).turns[0]?.state).toBe("stopped");
  expect(engine.turns).toHaveLength(0);
});

test("a failed turn waits for the person, and the retry takes the messages that wait", async () => {
  await h.send(chatA, "message-1", "One", true);
  const first = await turn(0);
  await h.send(chatA, "message-2", "Two");
  first.send({ kind: "session_started", engineSessionId: "s1" });
  first.send({ kind: "text_delta", text: "Let me" });
  first.send({ kind: "turn_failed", reason: "It broke." });
  await idle();
  let chat = await h.chat(chatA);
  expect(chat.turns[0]).toMatchObject({ state: "failed", failure: { kind: "engine", detail: "It broke." } });
  expect(chat.queue).toHaveLength(1);
  expect((await h.chats.list()).chats[0]).toMatchObject({ state: "failed", unread: true });
  expect(h.engine.turns).toHaveLength(1);
  const failed = chat.turns[0]?.id ?? "";
  await h.chats.retry(chatA, failed);
  const second = await turn(1);
  expect(second.request.prompt).toBe("One\n\nTwo");
  expect(await refusal(h.chats.retry(chatA, failed))).toContain("not-now");
  second.finish();
  await idle();
  chat = await h.chat(chatA);
  expect(chat.turns[1]).toMatchObject({ state: "done", retryOf: failed });
  expect(chat.queue).toEqual([]);
  expect(await refusal(h.chats.retry(chatA, chat.turns[1]?.id ?? ""))).toContain("not-now");
});

test("an engine that lost the conversation gets a new one, with what was said before", async () => {
  await h.send(chatA, "message-1", "One", true);
  (await turn(0)).finish("First answer.");
  await idle();
  await h.send(chatA, "message-2", "Two");
  (await turn(1)).send({ kind: "turn_failed", reason: "No such conversation." });
  await idle();
  await h.chats.retry(chatA, (await h.chat(chatA)).turns[1]?.id ?? "");
  const { request } = await turn(2);
  expect(request.history).toEqual({ kind: "new" });
  expect(request.prompt).toContain("Person: One\n\nYou: First answer.");
  expect(request.prompt).toEndWith("The new message:\n\nTwo");
});

test("an agent that changed its AI goes on with the conversation as text", async () => {
  let engine = handEngine("claude-code");
  await h.cleanUp();
  h = await harness({ engineFor: () => Promise.resolve(engine) });
  await h.send(chatA, "message-1", "One", true);
  await until(() => engine.turns.length === 1);
  engine.turns[0]?.finish("First answer.");
  await idle();
  engine = handEngine("codex");
  await h.send(chatA, "message-2", "Two");
  await until(() => engine.turns.length === 1);
  expect(engine.turns[0]?.request.history).toEqual({ kind: "new" });
  expect(engine.turns[0]?.request.prompt).toContain("You: First answer.");
  engine.turns[0]?.finish();
  await idle();
  expect(await h.chat(chatA)).toMatchObject({ engine: "codex", engineSessionId: "codex-0" });
});

test("a lost folder, no AI and an ended login each have their own failure", async () => {
  await h.cleanUp();
  let folder = false;
  let ready = false;
  const engine = handEngine();
  h = await harness({
    folderExists: () => Promise.resolve(folder),
    engineFor: () => Promise.resolve(ready ? engine : null),
  });
  const failure = async (): Promise<string | undefined> => {
    await idle();
    return (await h.chat(chatA)).turns.at(-1)?.failure?.kind;
  };
  const retry = async (): Promise<void> => h.chats.retry(chatA, (await h.chat(chatA)).turns.at(-1)?.id ?? "");
  await h.send(chatA, "message-1", "One", true);
  expect(await failure()).toBe("folder-missing");
  folder = true;
  await retry();
  expect(await failure()).toBe("no-engine");
  ready = true;
  await retry();
  await until(() => engine.turns.length === 1);
  engine.turns[0]?.send({ kind: "turn_failed", reason: "Expired.", loginExpired: true });
  expect(await failure()).toBe("login");
});

test("an approval waits for the person, and only the first answer counts", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  const answered = running.request.requestApproval(approval);
  const ask = await openAsk();
  expect((await h.chats.list()).chats[0]).toMatchObject({ state: "needs-you", unread: true });
  expect(h.marks).toEqual({ working: 1, needs_you: 1 });
  expect(await refusal(h.chats.answer(chatA, ask, { answer: "skip" }))).toContain("does not fit");
  const both = await Promise.allSettled([
    h.chats.answer(chatA, ask, { answer: "allow", remember: true }),
    h.chats.answer(chatA, ask, { answer: "deny" }),
  ]);
  expect(both.map((each) => each.status)).toEqual(["fulfilled", "rejected"]);
  expect(await answered).toBe("allow");
  expect((await h.chat(chatA)).turns[0]?.blocks).toMatchObject([
    { t: "approval", summary: "Write to Documents/exam.pdf", outcome: "allowed" },
  ]);
  expect((await h.chats.list()).chats[0]).toMatchObject({ state: "working", unread: false });
  expect(h.marks.needs_you).toBe(0);
});

test("questions take fitting answers, or a skip", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  const first = running.request.askQuestions([question]);
  const ask = await openAsk();
  const wrong = [[], [{ selected: [5] }], [{ selected: [0, 1] }]];
  for (const answers of wrong)
    expect(await refusal(h.chats.answer(chatA, ask, { answer: "answers", answers }))).toContain(
      "does not fit",
    );
  await h.chats.answer(chatA, ask, { answer: "answers", answers: [{ selected: [1], other: " " }] });
  expect(await first).toEqual([{ selected: [1] }]);
  const second = running.request.askQuestions([question]);
  await h.chats.answer(chatA, await openAsk(), { answer: "skip" });
  expect(await second).toBe("declined");
});

test("a stop while a card waits closes the card", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  const answered = running.request.requestApproval(approval);
  const ask = await openAsk();
  await h.chats.stop(chatA);
  expect(await answered).toBe("deny");
  await idle();
  expect((await h.chat(chatA)).turns[0]?.blocks).toMatchObject([{ outcome: "stopped" }]);
  expect(await refusal(h.chats.answer(chatA, ask, { answer: "deny" }))).toContain("already-answered");
  expect(await running.request.requestApproval(approval)).toBe("deny");
  expect(h.marks).toEqual({ working: 0, needs_you: 0 });
});

test("a card that nobody answers expires, and a silent engine is stopped", async () => {
  await h.cleanUp();
  h = await harness({ limits: { flushMs: 0, silenceMs: 60, askMs: 150, graceMs: 5, saveMs: 5 } });
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  // The wait for the person is longer than the silence limit, and does not count as silence.
  expect(await running.request.requestApproval(approval)).toBe("deny");
  expect((await h.chat(chatA)).turns[0]).toMatchObject({
    state: "running",
    blocks: [{ outcome: "expired" }],
  });
  await idle();
  expect((await h.chat(chatA)).turns[0]).toMatchObject({ state: "failed", failure: { kind: "no-answer" } });
});

test("text, a card and more text stay in order, and the final text replaces its pieces", async () => {
  await h.cleanUp();
  h = await harness({ limits: { flushMs: 1000, silenceMs: 60_000, askMs: 60_000, graceMs: 5, saveMs: 5 } });
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  running.send({ kind: "text_delta", text: "May " });
  running.send({ kind: "text_delta", text: "I?" });
  await Bun.sleep(5);
  void running.request.requestApproval(approval);
  await h.chats.answer(chatA, await openAsk(), { answer: "allow", remember: false });
  running.send({ kind: "text_delta", text: "Than" });
  running.finish("Thanks.");
  await idle();
  expect((await h.chat(chatA)).turns[0]?.blocks).toMatchObject([
    { t: "text", text: "May I?" },
    { t: "approval" },
    { t: "text", text: "Thanks." },
  ]);
});

test("a page that applies the changes shows the same chat as the server, on every device", async () => {
  await h.send(chatA, "message-1", "One", true);
  const start = await h.chats.get(chatA);
  const running = await turn(0);
  running.send({ kind: "text_delta", text: "He" });
  running.send({ kind: "text_delta", text: "llo" });
  await until(async () => (await h.chat(chatA)).turns[0]?.blocks.length === 1);
  const late = await h.chats.get(chatA);
  running.send({ kind: "tool_started", toolUseId: "t", name: "Read", summary: "Reads" });
  running.send({ kind: "tool_finished", toolUseId: "t", isError: false });
  await h.send(chatA, "message-2", "Two");
  running.finish();
  (await turn(1)).finish();
  await idle();
  await h.chats.rename(chatA, "New name");
  const end = await h.chat(chatA);
  const since = (seq: number): ChatChange[] => h.changes.slice(seq).map((each) => each.change);
  expect(pageCopy(start.chat, since(start.seq))).toEqual(end);
  expect(pageCopy(late.chat, since(late.seq))).toEqual(end);
});

test("the files that the agent made show with the turn, and its own files do not", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  await Bun.write(join(h.agent.folder, "exports", "A day in Rome.pdf"), "pdf");
  await Bun.write(join(h.agent.folder, "memory", "notes.md"), "note");
  await Bun.write(join(h.agent.folder, ".hidden", "x"), "x");
  running.finish();
  await idle();
  expect((await h.chat(chatA)).turns[0]?.files).toEqual(["exports/A day in Rome.pdf"]);
});

test("news goes out as a notification only when nobody saw it", async () => {
  await h.send(chatA, "message-1", "One", true);
  (await turn(0)).finish();
  await until(() => h.notices.length === 1);
  expect(h.notices).toEqual([{ kind: "finished", title: "One" }]);
  await h.chats.seen(chatA, (await h.chat(chatA)).news);
  expect((await h.chats.list()).chats[0]?.unread).toBe(false);
  await h.send(chatA, "message-2", "Two");
  (await turn(1)).finish();
  await idle();
  await h.chats.seen(chatA, (await h.chat(chatA)).news);
  await Bun.sleep(40);
  expect(h.notices).toHaveLength(1);
});

test("a deleted chat stops, loses its file, and does not come back", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  await h.chats.remove(chatA);
  running.finish();
  await Bun.sleep(30);
  expect(existsSync(join(h.home, "chats", `${chatA}.json`))).toBe(false);
  expect(h.removed).toEqual([chatA]);
  expect((await h.chats.list()).chats).toEqual([]);
  expect(await refusal(h.send(chatA, "message-2", "Two"))).toContain("chat-not-found");
  expect(h.marks.working).toBe(0);
});

test("a chat leaves with its agent, and returns when the same folder is added again", async () => {
  await h.send(chatA, "message-1", "One", true);
  await turn(0);
  await h.chats.agentsChanged([]);
  await idle();
  expect((await h.chats.list()).chats).toEqual([]);
  await h.chats.agentsChanged([{ ...h.agent, id: "agent-2" }]);
  expect((await h.chats.list()).chats).toMatchObject([{ id: chatA, agentId: "agent-2" }]);
  await h.send(chatA, "message-2", "Two");
  await turn(1);
});

test("after a crash in the middle of a turn, the chat is interrupted, unread, and can go on", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  running.send({ kind: "session_started", engineSessionId: "s1" });
  running.send({ kind: "text_delta", text: "Half an ans" });
  running.send({ kind: "tool_started", toolUseId: "t", name: "Read", summary: "Reads" });
  await until(async () => (await h.chat(chatA)).turns[0]?.blocks.length === 2);
  void running.request.requestApproval(approval);
  await openAsk();
  await h.send(chatA, "message-2", "Two");
  // A crash: the first manager never closes. The second reads the same files.
  const crashed = h;
  h = h.again();
  expect((await h.chats.list()).chats).toMatchObject([{ id: chatA, state: "failed", unread: true }]);
  const chat = await h.chat(chatA);
  expect(chat.turns[0]).toMatchObject({
    state: "failed",
    failure: { kind: "interrupted" },
    blocks: [{ text: "Half an ans" }, { state: "stopped" }, { outcome: "stopped" }],
  });
  expect(chat.queue).toHaveLength(1);
  expect(h.engine.turns).toHaveLength(0);
  await h.chats.retry(chatA, chat.turns[0]?.id ?? "");
  expect((await turn(0)).request).toMatchObject({
    history: { kind: "continue", engineSessionId: "s1" },
    prompt: "One\n\nTwo",
  });
  await crashed.chats.close();
});

test("a normal stop of Agent Hub also shows the turn as interrupted", async () => {
  await h.send(chatA, "message-1", "One", true);
  await turn(0);
  await h.chats.close();
  h = h.again();
  expect((await h.chat(chatA)).turns[0]?.failure?.kind).toBe("interrupted");
});

test("a message that was kept but never started shows as interrupted", async () => {
  await h.send(chatA, "message-1", "One", true);
  (await turn(0)).finish();
  await idle();
  await h.chats.close();
  const file = join(h.home, "chats", `${chatA}.json`);
  const kept = JSON.parse(await readFile(file, "utf8")) as { queue: unknown[] };
  kept.queue.push({ id: "message-2", text: "Two", files: [], skill: null, at: "2026-01-01T12:00:00.000Z" });
  await writeFile(file, JSON.stringify(kept));
  h = h.again();
  expect(await texts()).toEqual([["One"], ["Two"]]);
  expect((await h.chat(chatA)).turns[1]?.failure?.kind).toBe("interrupted");
});

test("a broken chat file costs only that chat", async () => {
  await h.send(chatA, "message-1", "One", true);
  await h.send(chatB, "message-2", "Two", true);
  await h.chats.close();
  await writeFile(join(h.home, "chats", `${chatA}.json`), "{ broken");
  h = h.again();
  expect((await h.chats.list()).chats.map((each) => each.id)).toEqual([chatB]);
});

test("a new conversation that failed before it said anything starts again with the history", async () => {
  let engine = handEngine("claude-code");
  await h.cleanUp();
  h = await harness({ engineFor: () => Promise.resolve(engine) });
  await h.send(chatA, "message-1", "One", true);
  await until(() => engine.turns.length === 1);
  engine.turns[0]?.finish("First answer.");
  await idle();
  engine = handEngine("codex");
  await h.send(chatA, "message-2", "Two");
  await until(() => engine.turns.length === 1);
  engine.turns[0]?.send({ kind: "session_started", engineSessionId: "codex-new" });
  engine.turns[0]?.send({ kind: "turn_failed", reason: "Expired.", loginExpired: true });
  await idle();
  await h.chats.retry(chatA, (await h.chat(chatA)).turns[1]?.id ?? "");
  await until(() => engine.turns.length === 2);
  expect(engine.turns[1]?.request.history).toEqual({ kind: "new" });
  expect(engine.turns[1]?.request.prompt).toContain("You: First answer.");
});

test("stop and close also end a turn whose AI does not even start", async () => {
  await h.cleanUp();
  h = await harness({ engineFor: () => new Promise(() => undefined) });
  await h.send(chatA, "message-1", "One", true);
  await h.chats.stop(chatA);
  await idle();
  expect((await h.chat(chatA)).turns[0]?.state).toBe("stopped");
  await h.send(chatA, "message-2", "Two");
  await h.chats.close();
  expect(h.marks.working).toBe(0);
});

test("the time limit also counts while the AI gets ready", async () => {
  await h.cleanUp();
  h = await harness({
    engineFor: () => new Promise(() => undefined),
    limits: { flushMs: 0, silenceMs: 30, askMs: 1000, graceMs: 5, saveMs: 5 },
  });
  await h.send(chatA, "message-1", "One", true);
  await idle();
  expect((await h.chat(chatA)).turns[0]?.failure?.kind).toBe("no-answer");
});

test("a message that was stopped before the AI heard it goes with the next one", async () => {
  await h.send(chatA, "message-1", "One", true);
  (await turn(0)).finish();
  await idle();
  await h.send(chatA, "message-2", "The exam is on Friday.");
  await h.chats.stop(chatA);
  await idle();
  const before = h.engine.turns.length;
  await h.send(chatA, "message-3", "When is it?");
  expect((await turn(before)).request.prompt).toBe("The exam is on Friday.\n\nWhen is it?");
});

test("removing an agent does not start the messages that wait", async () => {
  await h.send(chatA, "message-1", "One", true);
  await turn(0);
  await h.send(chatA, "message-2", "Two");
  await h.chats.agentsChanged([]);
  await idle();
  await h.chats.agentsChanged([h.agent]);
  const chat = await h.chat(chatA);
  expect(chat.turns.map((each) => each.state)).toEqual(["stopped"]);
  expect(chat.queue).toHaveLength(1);
});

test("a chat file that another program holds for a moment is read again", async () => {
  await h.send(chatA, "message-1", "One", true);
  await h.chats.close();
  const first = h.files;
  let busy = 2;
  h = h.again({
    files: {
      ...first,
      open: (id) => {
        const file = first.open(id);
        const read = (): ReturnType<typeof file.read> =>
          busy-- > 0 ? Promise.reject(Object.assign(new Error("busy"), { code: "EBUSY" })) : file.read();
        return { ...file, read };
      },
    },
  });
  expect((await h.chats.list()).chats.map((each) => each.id)).toEqual([chatA]);
});

test("a notice in the middle of a text does not repeat the text", async () => {
  await h.send(chatA, "message-1", "One", true);
  const running = await turn(0);
  running.send({ kind: "text_delta", text: "Hello " });
  running.send({ kind: "notice", text: "A note." });
  running.send({ kind: "text_delta", text: "world" });
  running.finish("Hello world");
  await idle();
  expect((await h.chat(chatA)).turns[0]?.blocks).toMatchObject([
    { t: "text", text: "Hello world" },
    { t: "notice" },
  ]);
});

test("a chat that starts with a greeting takes its name from the next message", async () => {
  await h.send(chatA, "message-1", "Hola!", true);
  expect((await h.chat(chatA)).title).toBe("Hola!");
  await h.send(chatA, "message-2", "Quiero un ejercicio de fracciones");
  expect((await h.chat(chatA)).title).toBe("Quiero un ejercicio de fracciones");
  await h.send(chatA, "message-3", "Y otro de historia");
  expect((await h.chat(chatA)).title).toBe("Quiero un ejercicio de fracciones");
});

test("a limit of the AI ends the turn with its kind and its time", async () => {
  await h.send(chatA, "message-1", "Hello", true);
  const at = "2026-12-22T18:00:00.000Z";
  (await turn(0)).send({ kind: "turn_failed", reason: "Limit.", limit: { kind: "wait", until: at } });
  await idle();
  expect((await h.chat(chatA)).turns[0]?.failure).toEqual({ kind: "limit", detail: "Limit.", until: at });
});

test("a message carries its level to the engine, which hears when it changed", async () => {
  const say = (id: string, level?: "basic" | "normal" | "maximum"): Promise<void> =>
    h.chats.send(
      chatA,
      SendMessageBody.parse({
        id,
        text: "Hi",
        newChatFor: h.agent.id,
        ...(level === undefined ? {} : { level }),
      }),
    );
  const next = async (index: number): Promise<unknown> => {
    const running = await turn(index);
    running.finish();
    await idle();
    return running.request.level;
  };
  await say("message-1", "basic");
  expect(await next(0)).toEqual({ level: "basic", changed: false });
  await say("message-2", "basic");
  expect(await next(1)).toEqual({ level: "basic", changed: false });
  await say("message-3");
  expect(await next(2)).toEqual({ level: "normal", changed: true });
  expect((await h.chat(chatA)).turns.map((each) => each.messages[0]?.level)).toEqual([
    "basic",
    "basic",
    undefined,
  ]);
});

test("a new try can take another level", async () => {
  await h.send(chatA, "message-1", "Hi", true);
  (await turn(0)).send({ kind: "turn_failed", reason: "Used up", limit: { kind: "wait" } });
  await idle();
  await h.chats.retry(chatA, (await h.chat(chatA)).turns[0]?.id ?? "", "basic");
  expect((await turn(1)).request.level?.level).toBe("basic");
});
