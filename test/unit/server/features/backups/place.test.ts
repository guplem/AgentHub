import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Agent } from "../../../../../src/shared/agents.ts";
import {
  copyLive,
  dayOf,
  daysToRemove,
  findCopies,
  historyDays,
  historyFile,
  keepHistory,
  openPlace,
  pickFolder,
  rootOf,
  type LiveCopy,
} from "../../../../../src/server/features/backups/place.ts";
import type { PlaceFailure } from "../../../../../src/server/features/backups/problems.ts";
import { scanFolder } from "../../../../../src/server/features/backups/scan.ts";
import { unzipTo } from "../../../../../src/server/features/backups/zip.ts";
import { put, read, tempFolder } from "./disk.ts";

let root = "";
let place = "";
let remove: () => Promise<void>;
beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  place = join(root, "USB");
  await mkdir(place);
});
afterEach(() => remove());

function agent(id: string, name: string): Agent {
  return {
    id,
    name,
    folder: join(root, "agents", id),
    color: "green",
    icon: "book",
    engine: null,
    trust: "ask",
    backup: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

const at = (day: number, hour = 9): Date => new Date(2026, 11, day, hour);

async function copy(of: Agent, now: Date, keep = 14): Promise<LiveCopy> {
  await openPlace(place, false);
  const result = await copyLive(place, of, await scanFolder(of.folder), now);
  await keepHistory(place, result.folder, now, keep);
  return result;
}

test("a live copy, a daily copy and a record stand side by side", async () => {
  const one = agent("1", "Clase de 3º: ayuda");
  await put(one.folder, { "AGENTS.md": "hola" });
  await copy(one, at(21));
  const [found] = await findCopies(rootOf(place));
  expect(found?.folder).toBe("Clase de 3º ayuda");
  expect(found?.record).toMatchObject({ id: "1", name: "Clase de 3º: ayuda", color: "green", icon: "book" });
  expect(await read(join(rootOf(place), found!.folder))).toEqual({ "AGENTS.md": "hola" });
  expect(await historyDays(rootOf(place), found!.folder)).toEqual(["2026-12-21"]);
  expect((await readdir(rootOf(place))).sort()).toEqual([".agent-hub", "Clase de 3º ayuda", "history"]);
});

test("two agents with the same name, and one named history, each get their own folder", async () => {
  const agents = [agent("1", "Recipes"), agent("2", "recipes"), agent("3", "History")];
  for (const each of agents) {
    await put(each.folder, { "a.md": each.id });
    await copy(each, at(21));
    await copy(each, at(22));
  }
  const copies = await findCopies(rootOf(place));
  expect(copies.map((found) => [found.folder, found.record?.id]).sort()).toEqual([
    ["History (2)", "3"],
    ["Recipes", "1"],
    ["recipes (2)", "2"],
  ]);
});

test("an agent keeps its folder when its name changes, and the record says the new name", async () => {
  const one = agent("1", "Gym");
  await put(one.folder, { "a.md": "a" });
  await copy(one, at(20));
  await copy({ ...one, name: "Sport" }, at(21));
  const copies = await findCopies(rootOf(place));
  expect(copies).toHaveLength(1);
  expect(copies[0]).toMatchObject({ folder: "Gym", record: { name: "Sport" } });
});

test("a folder that nobody knows is never taken over", () => {
  const one = { id: "1", name: "Gym" };
  expect(pickFolder(one, [{ folder: "gym", record: null }])).toBe("Gym (2)");
});

test("makes one daily copy per day, only after a change, with how the agent was", async () => {
  const one = agent("1", "Gym");
  await put(one.folder, { "a.md": "monday" });
  await copy(one, at(14, 9));
  await put(one.folder, { "a.md": "monday night" });
  await copy(one, at(14, 22));
  await copy(one, at(15));
  await copy(one, at(16));
  await put(one.folder, { "a.md": "thursday" });
  await copy(one, at(17));
  expect(await historyDays(rootOf(place), "Gym")).toEqual(["2026-12-17", "2026-12-15", "2026-12-14"]);
  await unzipTo(historyFile(rootOf(place), "Gym", "2026-12-15"), join(root, "out"));
  expect(await read(join(root, "out"))).toEqual({ "a.md": "monday night" });
});

test("keeps the last days, and the newest older copy", async () => {
  const one = agent("1", "Gym");
  for (const day of [1, 2, 3, 20, 21]) {
    await put(one.folder, { "a.md": String(day) });
    await copy(one, at(day), 7);
  }
  expect(await historyDays(rootOf(place), "Gym")).toEqual(["2026-12-21", "2026-12-20", "2026-12-03"]);
  expect(daysToRemove(["2026-12-14", "2026-12-15"], at(21), 7)).toEqual([]);
  expect(daysToRemove(["2026-12-13", "2026-12-14", "2026-12-15"], at(21), 7)).toEqual(["2026-12-13"]);
  expect(dayOf(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
});

test("a place that is away, or that lost its copies, is not filled by itself", async () => {
  const reason = async (hadCopies: boolean): Promise<string> =>
    openPlace(place, hadCopies).then(
      () => "ok",
      (error: unknown) => (error as PlaceFailure).reason,
    );
  expect(await reason(true)).toBe("changed");
  expect(await reason(false)).toBe("ok");
  expect(await reason(true)).toBe("ok");
  await rm(place, { recursive: true });
  expect(await reason(true)).toBe("offline");
  await writeFile(place, "a file");
  expect(await reason(false)).toBe("offline");
});
