import { expect, test } from "bun:test";
import type { Chat } from "../../../../../src/shared/chats.ts";
import { heldFolder, holdChats, type HoldDeps } from "../../../../../src/server/features/chats/archive.ts";

const chat = (id: string): Chat => ({
  id,
  agentId: "old",
  folder: "/old",
  title: id,
  createdAt: "",
  lastActivityAt: "",
  engine: "codex",
  engineSessionId: "s",
  turns: [],
  queue: [],
  news: 0,
  seen: 0,
});

const target = { agentId: "me", folder: "/new" };

function disk(failAt = Infinity): { files: Map<string, Chat>; shown: string[]; deps: HoldDeps } {
  const files = new Map<string, Chat>();
  const shown: string[] = [];
  let count = 0;
  return {
    files,
    shown,
    deps: {
      isThere: (id) => id === "mine0000",
      taken: new Set(["mine0000", "other000"]),
      files: {
        open: (id) => ({
          read: () => Promise.resolve(files.get(id) ?? null),
          write: (value) => {
            count += 1;
            if (count >= failAt) return Promise.reject(new Error("full"));
            files.set(id, value!);
            return Promise.resolve();
          },
          update: () => Promise.reject(new Error("unused")),
        }),
        remove: (id) => Promise.resolve(void files.delete(id)),
      },
      now: "",
      newId: () => crypto.randomUUID(),
      show: ({ id }) => shown.push(id),
    },
  };
}

test("held chats stay marked until they show, and go when the restore fails", async () => {
  const { files, shown, deps } = disk();
  const chats = ["mine0000", "other000", "free0000"].map(chat);
  const held = await holdChats(chats, target, deps);
  // The agent has the first one still, and the second one is of another agent.
  expect(files.size).toBe(2);
  expect(files.has("other000")).toBe(false);
  expect([...files.values()].map(heldFolder)).toEqual(["/new", "/new"]);
  expect(shown).toEqual([]);
  await held.drop();
  expect(files.size).toBe(0);
});

test("a disk that fills up in the middle keeps none", async () => {
  const { files, deps } = disk(2);
  const failed = await holdChats([chat("free0000"), chat("free0001")], target, deps).catch(() => "failed");
  expect(failed).toBe("failed");
  expect(files.size).toBe(0);
});

test("a chat whose own id is in use gets the same other id each time", async () => {
  const first = disk();
  const second = disk();
  await holdChats([chat("other000")], target, first.deps);
  await holdChats([chat("other000")], target, second.deps);
  expect([...first.files.keys()]).toEqual([...second.files.keys()]);
  // The second restore finds what the first one brought.
  const third = disk();
  await holdChats([chat("other000")], target, {
    ...third.deps,
    taken: new Set(["other000", ...first.files.keys()]),
  });
  expect(third.files.size).toBe(0);
});
