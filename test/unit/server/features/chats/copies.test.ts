import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CopyFiles } from "../../../../../src/server/features/chats/copies.ts";
import { newChat } from "../../../../../src/server/features/chats/recover.ts";
import { jsonStore, type JsonStore } from "../../../../../src/server/state/store.ts";
import type { Agent } from "../../../../../src/shared/agents.ts";
import { Chat } from "../../../../../src/shared/chats.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agenthub-copies-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("a copy waits for a chat that is on its way to a slow disk", async () => {
  const id = crypto.randomUUID();
  const path = join(root, `${id}.json`);
  const disk = jsonStore<Chat | null>(path, Chat.nullable(), () => null);
  const { promise: goesOn, resolve: goOn } = Promise.withResolvers<undefined>();
  let slow = false;
  const file: JsonStore<Chat | null> = {
    ...disk,
    write: async (chat) => {
      if (slow) await goesOn;
      await disk.write(chat);
    },
  };
  const copies = new CopyFiles(join(root, "copies"));
  const followed = copies.follow(id, file);
  const at = "2026-12-23T08:00:00.000Z";
  const agent: Agent = {
    id: "agent",
    name: "Kitchen",
    folder: root,
    color: "blue",
    icon: "bot",
    engine: null,
    trust: "ask",
    backup: true,
    createdAt: at,
  };
  const chat = newChat(id, agent, at);
  await followed.write({ ...chat, title: "Before" });

  slow = true;
  const written = followed.write({ ...chat, title: "The end" });
  const copied = copies.of([{ id, path, working: false }]);
  await Bun.sleep(50);
  goOn(undefined);
  await written;
  expect(await readFile((await copied).get(id) ?? "", "utf8")).toContain("The end");
});
