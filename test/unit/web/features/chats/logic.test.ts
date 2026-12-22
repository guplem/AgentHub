import { expect, test } from "bun:test";
import type { Chat, ChatBlock, ChatSummary, ChatTurn } from "../../../../../src/shared/chats.ts";
import {
  addToDraft,
  keepDraft,
  readDraft,
  type DraftStorage,
} from "../../../../../src/web/features/chats/drafts.ts";
import {
  heard,
  loaded,
  notSynced,
  startLoad,
  type Synced,
} from "../../../../../src/web/features/chats/synced.ts";
import {
  badgesOf,
  currentStep,
  partsOf,
  pathInFolder,
  skillLabel,
  turnViews,
  withChat,
} from "../../../../../src/web/features/chats/view.ts";

const add = (value: string, change: string): string => value + change;
type Text = Synced<string, string>;

test("events before, during and after an answer apply once each", () => {
  let state: Text = startLoad(notSynced as Text);
  state = heard(state, 4, "d", add);
  state = heard(state, 5, "e", add);
  expect(state.value).toBeUndefined();
  state = loaded(state, "abcd", 4, add);
  expect(state.value).toBe("abcde");
  state = heard(state, 5, "e", add);
  state = heard(state, 6, "f", add);
  expect(state.value).toBe("abcdef");
});

test("while it loads again, the page keeps going, and the new answer wins", () => {
  let state: Text = loaded(notSynced as Text, "abc", 3, add);
  state = startLoad(state);
  state = heard(state, 4, "d", add);
  expect(state.value).toBe("abcd");
  // A new run of the server counts from the start again.
  state = heard(state, 1, "x", add);
  expect(state.value).toBe("abcd");
  state = loaded(state, "new", 0, add);
  expect(state.value).toBe("newdx");
});

const step = (id: string, state: "running" | "done" = "done"): ChatBlock => ({
  t: "step",
  id,
  summary: id,
  state,
});
const text = (id: string, words: string): ChatBlock => ({ t: "text", id, text: words });
const turn = (id: string, messages: string[], more: Partial<ChatTurn> = {}): ChatTurn => ({
  id,
  retryOf: null,
  messages: messages.map((each) => ({ id: each, text: each, files: [], skill: null, at: "" })),
  blocks: [],
  state: "done",
  failure: null,
  files: [],
  startedAt: "",
  endedAt: null,
  ...more,
});

test("steps that follow each other become one line, and empty text shows nothing", () => {
  const parts = partsOf([text("t1", "Hi"), step("a"), text("t2", " \n"), step("b"), text("t3", "Bye")]);
  expect(parts.map((part) => part.t)).toEqual(["text", "steps", "text"]);
  expect(parts[1]).toMatchObject({ steps: [{ id: "a" }, { id: "b" }] });
});

test("a retry shows the messages once and hides the failure before it", () => {
  const chat = {
    turns: [turn("1", ["a"], { state: "failed" }), turn("2", ["a", "b"], { retryOf: "1" })],
    queue: [],
  } as unknown as Chat;
  const views = turnViews(chat);
  expect(views.map((view) => view.messages.map((message) => message.id))).toEqual([["a"], ["b"]]);
  expect(views.map((view) => view.retried)).toEqual([true, false]);
  expect(views.map((view) => view.last)).toEqual([false, true]);
});

test("the working line names the step that runs", () => {
  expect(currentStep(turn("1", [], { blocks: [step("Reads notes.md", "running")] }))).toBe("Reads notes.md");
  expect(currentStep(turn("1", [], { blocks: [step("Reads notes.md")] }))).toBeNull();
});

test("a skill reads as words", () => {
  expect(skillLabel("create-exercise")).toBe("Create exercise");
  expect(skillLabel("plan_week")).toBe("Plan week");
});

test("a link of an answer opens only files of the agent's folder", () => {
  expect(pathInFolder("/home/ana/Class", "exports/A%20day.pdf")).toBe("exports/A day.pdf");
  expect(pathInFolder("/home/ana/Class", "./exports/a.md#top")).toBe("exports/a.md");
  expect(pathInFolder("/home/ana/Class", "/home/ana/Class/exports/a.md")).toBe("exports/a.md");
  expect(pathInFolder("/home/ana/Class", "/home/ana/Classes/a.md")).toBeNull();
  expect(pathInFolder("/home/ana/Class", "../secret.txt")).toBeNull();
  expect(pathInFolder("/home/ana/Class", "javascript:alert(1)")).toBeNull();
  expect(pathInFolder("C:\\Users\\Ana\\Class", "c:\\users\\ana\\class\\exports\\a.md")).toBe("exports/a.md");
  expect(pathInFolder("C:\\Users\\Ana\\Class", "file:///C:/Users/Ana/Class/a.md")).toBe("a.md");
});

const summary = (id: string, agentId: string, at: string, more: Partial<ChatSummary> = {}): ChatSummary => ({
  id,
  agentId,
  title: id,
  lastActivityAt: at,
  state: "idle",
  unread: false,
  ...more,
});

test("the badges of an agent add up its chats", () => {
  const badges = badgesOf([
    summary("1", "a", "2026-01-02", { unread: true }),
    summary("2", "a", "2026-01-03", { state: "needs-you" }),
    summary("3", "a", "2026-01-01", { state: "working" }),
    summary("4", "b", "2026-01-01"),
  ]);
  expect(badges).toEqual({
    a: { unread: 2, working: true, lastActivityAt: "2026-01-03" },
    b: { unread: 0, working: false, lastActivityAt: "2026-01-01" },
  });
});

test("a chat that changes moves to the top of the list, once", () => {
  const list = withChat(
    [summary("1", "a", "2026-01-02"), summary("2", "a", "2026-01-01")],
    summary("2", "a", "2026-01-03"),
  );
  expect(list.map((chat) => chat.id)).toEqual(["2", "1"]);
});

test("a draft survives a reload, and an empty one leaves nothing", () => {
  const data = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
  keepDraft("chat-1", { text: "Half", files: ["attachments/a.png"] }, storage);
  expect(readDraft("chat-1", storage)).toEqual({ text: "Half", files: ["attachments/a.png"] });
  expect(readDraft("chat-2", storage)).toEqual({ text: "", files: [] });
  keepDraft("chat-1", { text: "", files: [] }, storage);
  expect(data.size).toBe(0);
});

test("a prepared text goes after what the person wrote and did not send", () => {
  const kept = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
  addToDraft("new-a", "Plan my week", storage);
  expect(readDraft("new-a", storage).text).toBe("Plan my week");
  addToDraft("new-a", "Plan my week", storage);
  expect(readDraft("new-a", storage).text).toBe("Plan my week");
  keepDraft("new-a", { text: "Half a thought", files: ["attachments/a.png"] }, storage);
  addToDraft("new-a", "Plan my week", storage);
  expect(readDraft("new-a", storage)).toEqual({
    text: "Half a thought\n\nPlan my week",
    files: ["attachments/a.png"],
  });
});
