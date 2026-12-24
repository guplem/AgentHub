import { expect, test } from "bun:test";
import {
  Drafts,
  emptyDraft,
  joinDrafts,
  type Draft,
  type DraftStorage,
} from "../../../../../src/web/features/chats/drafts.ts";

function browser(): { data: Map<string, string>; storage: DraftStorage } {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    },
  };
}
const skill = { name: "price-list", path: "skills/price-list/SKILL.md" };

test("a draft survives a reload, with its files and its skill, and an empty one leaves nothing", () => {
  const { data, storage } = browser();
  const draft = { ...emptyDraft, text: "Half", files: ["attachments/a.png"], skill };
  new Drafts(storage).keep("chat-1", draft);
  const after = new Drafts(storage);
  expect(after.read("chat-1")).toEqual(draft);
  expect(after.read("chat-2")).toEqual(emptyDraft);
  after.keep("chat-1", emptyDraft);
  expect(data.size).toBe(0);
});

test("a draft of an earlier version, with no skill, still opens", () => {
  const { data, storage } = browser();
  data.set("agenthub.draft.chat-1", JSON.stringify({ text: "Old", files: [] }));
  expect(new Drafts(storage).read("chat-1")).toEqual({ ...emptyDraft, text: "Old" });
});

test("a text that comes to the box goes after what the person wrote, once", () => {
  const drafts = new Drafts(browser().storage);
  const added = { ...emptyDraft, text: "Plan my week" };
  drafts.add("new-a", added);
  drafts.add("new-a", added);
  expect(drafts.read("new-a").text).toBe("Plan my week");
  drafts.keep("new-a", { ...emptyDraft, text: "Half a thought", files: ["attachments/a.png"] });
  drafts.add("new-a", { ...added, files: ["attachments/a.png", "attachments/b.png"], skill });
  expect(drafts.read("new-a")).toEqual({
    ...emptyDraft,
    text: "Half a thought\n\nPlan my week",
    files: ["attachments/a.png", "attachments/b.png"],
    skill,
  });
});

test("a short text that comes back is not lost inside a longer one", () => {
  const drafts = new Drafts(browser().storage);
  drafts.keep("chat-1", { ...emptyDraft, text: "book the room" });
  drafts.add("chat-1", { ...emptyDraft, text: "ok" });
  expect(drafts.read("chat-1").text).toBe("book the room\n\nok");
});

test("a second skill stays as words", () => {
  const drafts = new Drafts(browser().storage);
  drafts.keep("chat-1", { ...emptyDraft, skill });
  const other = { name: "new-pattern", path: "skills/new-pattern/SKILL.md" };
  drafts.add("chat-1", { text: "In blue", files: [], skill: other });
  expect(drafts.read("chat-1")).toEqual({ ...emptyDraft, text: "New pattern\n\nIn blue", files: [], skill });
});

test("the box hears a change from elsewhere, and works with no storage", () => {
  const drafts = new Drafts(null);
  let heard = 0;
  const undo = drafts.subscribe("chat-1", () => (heard += 1));
  drafts.add("chat-1", { ...emptyDraft, text: "Back" });
  expect(heard).toBe(1);
  undo();
  drafts.keep("chat-1", { ...emptyDraft, text: "Later" });
  expect(heard).toBe(1);
  expect(drafts.read("chat-1").text).toBe("Later");
});

test("another tab changes a draft only while no box shows it here", () => {
  const { data, storage } = browser();
  const drafts = new Drafts(storage);
  const write = (text: string): void => {
    data.set("agenthub.draft.chat-1", JSON.stringify({ ...emptyDraft, text }));
    drafts.changedElsewhere("agenthub.draft.chat-1");
  };
  drafts.keep("chat-1", { ...emptyDraft, text: "Mine" });
  write("Theirs");
  expect(drafts.read("chat-1").text).toBe("Theirs");
  const undo = drafts.subscribe("chat-1", () => undefined);
  write("Later");
  expect(drafts.read("chat-1").text).toBe("Theirs");
  undo();
});

test("a prepared text is ready to go only while it stands alone", () => {
  const drafts = new Drafts(browser().storage);
  const ready = { ...emptyDraft, text: "Plan my week", prepared: "ready" as const };
  drafts.add("new-a", ready);
  expect(drafts.read("new-a").prepared).toBe("ready");
  // The same text again changes nothing. Another one does.
  drafts.add("new-a", ready);
  expect(drafts.read("new-a").prepared).toBe("ready");
  drafts.add("new-a", { ...ready, text: "And my month" });
  expect(drafts.read("new-a").prepared).toBeNull();
  drafts.keep("new-b", { ...emptyDraft, text: "Half a thought" });
  drafts.add("new-b", ready);
  expect(drafts.read("new-b").prepared).toBeNull();
});

test("a text that comes back to the box brings its level, unless the person picked another", () => {
  const added = { text: "Hi", files: [], skill: null, level: "basic" as const };
  expect(joinDrafts(emptyDraft, added).level).toBe("basic");
  expect(joinDrafts({ ...emptyDraft, level: "maximum" }, added).level).toBe("maximum");
  expect("level" in joinDrafts(emptyDraft, { text: "Hi", files: [], skill: null })).toBe(false);
});

test("a level that the person picked stays after a reload, also with no text", () => {
  const kept = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
  new Drafts(storage).keep("a", { ...emptyDraft, level: "basic" });
  expect(new Drafts(storage).read("a").level).toBe("basic");
});

test("a sentence that the person never finished makes room for the next one", () => {
  const ask = (text: string): Draft => ({ ...emptyDraft, text, prepared: "open" });
  const first = joinDrafts(emptyDraft, ask("It is for: "));
  expect(first).toEqual(ask("It is for: "));
  expect(joinDrafts(first, ask("I would like: "))).toEqual(ask("I would like: "));
  // A file stays, and the next sentence is still one to finish.
  const withFile = { ...first, files: ["a.pdf"] };
  expect(joinDrafts(withFile, ask("I would like: "))).toEqual({ ...ask("I would like: "), files: ["a.pdf"] });
  // What the person wrote stays.
  expect(joinDrafts({ ...first, text: "It is for: my exams" }, ask("I would like: ")).text).toBe(
    "It is for: my exams\n\nI would like: ",
  );
});
