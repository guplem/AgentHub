import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  folderState,
  madeFiles,
  safeFileName,
  saveAttachment,
} from "../../../../../src/server/features/chats/files.ts";
import { chatNotice } from "../../../../../src/server/features/chats/notices.ts";
import { promptOf } from "../../../../../src/server/features/chats/prompt.ts";
import type { Agent } from "../../../../../src/shared/agents.ts";
import type { Chat, ChatMessage, ChatTurn } from "../../../../../src/shared/chats.ts";

let folder = "";
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "agenthub-chat-files-"));
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

const message = (id: string, text: string, more: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  text,
  files: [],
  skill: null,
  at: "2026-01-01T10:00:00.000Z",
  ...more,
});
const turn = (messages: ChatMessage[], more: Partial<ChatTurn> = {}): ChatTurn => ({
  id: crypto.randomUUID(),
  retryOf: null,
  messages,
  blocks: [],
  state: "done",
  failure: null,
  files: [],
  startedAt: "",
  endedAt: "",
  ...more,
});
const chat = (turns: ChatTurn[]): Chat => ({ turns }) as unknown as Chat;
const skill = { name: "create-exercise", path: "skills/create-exercise/SKILL.md" };

test("a file name keeps its words and loses what Windows, Linux or a path refuses", () => {
  expect(safeFileName("Menú de la semana.pdf")).toBe("Menú de la semana.pdf");
  expect(safeFileName("../../etc/passwd")).toBe("passwd");
  expect(safeFileName("C:\\Users\\me\\a:b?.txt")).toBe("a b.txt");
  expect(safeFileName("..")).toBe("file");
  expect(safeFileName("")).toBe("file");
  expect(safeFileName(".env")).toBe("env");
  expect(safeFileName("aux.txt")).toBe("file aux.txt");
  expect(safeFileName(`${"a".repeat(300)}.jpeg`)).toHaveLength(105);
});

test("an attachment never writes over another one", async () => {
  const save = (text: string): Promise<string> =>
    saveAttachment(folder, "photo.png", new TextEncoder().encode(text));
  expect(await Promise.all([save("one"), save("two")]).then((paths) => paths.sort())).toEqual([
    "attachments/photo (2).png",
    "attachments/photo.png",
  ]);
  expect(await readFile(join(folder, "attachments", "photo.png"), "utf8")).toMatch(/one|two/);
});

test("an attachment never makes a lost agent folder again", async () => {
  const lost = join(folder, "moved-away");
  const refused = await saveAttachment(lost, "a.png", new Uint8Array([1])).catch((error: unknown) => error);
  expect(refused).toMatchObject({ message: "folder-missing" });
  expect(await Bun.file(join(lost, "attachments", "a.png")).exists()).toBe(false);
});

test("a folder with too many files shows only what is new in exports", async () => {
  const big = join(folder, "big");
  for (const name of ["a", "b", "c"]) {
    for (let index = 0; index < 4; index += 1) await Bun.write(join(big, name, `${String(index)}.txt`), "x");
  }
  const before = await folderState(big, 5);
  await Bun.write(join(big, "exports", "exam.pdf"), "pdf");
  await Bun.write(join(big, "a", "0.txt"), "changed");
  expect(madeFiles(before, await folderState(big, 5))).toEqual(["exports/exam.pdf"]);
});

test("new and changed files count as made; attachments do not", async () => {
  await Bun.write(join(folder, "exports", "old.md"), "old");
  await Bun.write(join(folder, "exports", "same.md"), "same");
  const before = await folderState(folder);
  await Bun.write(join(folder, "exports", "old.md"), "old, changed");
  await Bun.write(join(folder, "exports", "new.md"), "new");
  await saveAttachment(folder, "more.png", new Uint8Array([1]));
  expect(madeFiles(before, await folderState(folder))).toEqual(["exports/new.md", "exports/old.md"]);
  expect((await folderState(join(folder, "nothing-here"))).files.size).toBe(0);
});

test("the prompt names the skill and the files", () => {
  const sent = message("1", "About Rome", { skill, files: ["attachments/photo.png"] });
  expect(promptOf(chat([]), [sent], true)).toBe(
    'Use the skill "create-exercise": follow skills/create-exercise/SKILL.md.\n\nAbout Rome\n\nAttached files, in this folder:\n- attachments/photo.png',
  );
});

test("an engine that knows the chat still gets a message it never heard", () => {
  const heard = turn([message("1", "One")]);
  const lost = turn([message("2", "Two")], { state: "failed" });
  const now = message("3", "Three");
  const running = turn([now], { state: "running" });
  expect(promptOf(chat([heard, lost, running]), [now], true)).toBe("Two\n\nThree");
});

test("a retry does not tell the engine the same message twice", () => {
  const one = message("1", "One");
  const lost = turn([one], { state: "failed" });
  expect(promptOf(chat([lost, turn([one], { state: "running" })]), [one], true)).toBe("One");
  expect(promptOf(chat([lost, turn([one], { state: "running" })]), [one], false)).toBe("One");
});

test("a notification opens the chat and speaks each language", () => {
  const notice = chatNotice(
    { id: "a1", name: "Class helper" } as Agent,
    { id: "c1", agentId: "a1", title: "Rome", lastActivityAt: "", state: "idle", unread: true },
    "finished",
  );
  expect(notice.url).toBe("/agents/a1/chat/c1");
  expect(notice.texts.es).toEqual({ title: "Class helper", body: "Ha respondido: Rome" });
});

test("a change in a memory with a Spanish name is not a file for the person, a result is", async () => {
  const spanish = join(folder, "spanish");
  const before = await folderState(spanish);
  await Bun.write(join(spanish, "datos", "temas.md"), "x");
  await Bun.write(join(spanish, "exportaciones", "resumen.md"), "x");
  expect(madeFiles(before, await folderState(spanish))).toEqual(["exportaciones/resumen.md"]);
});

test("the AI hears what a procedure is, in the three languages, and only when the person says it", () => {
  const heard = (text: string): string => promptOf(chat([]), [{ ...message("m1", "x"), text }], true);
  for (const text of [
    "Make a procedure for my exams",
    "Convierte esto en un procedimiento",
    "Vull canviar el procediment «Menú»",
  ]) {
    expect(heard(text)).toStartWith(`${text}\n\n(Note from Agent Hub:`);
    expect(heard(text)).toContain("skills/<short-name>/SKILL.md");
  }
  expect(heard("How do I proceed?")).toBe("How do I proceed?");
});
