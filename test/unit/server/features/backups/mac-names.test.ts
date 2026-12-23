// File names and hidden files of a Mac, in the copies.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isJunkFile } from "../../../../../src/server/features/backups/junk.ts";
import { hasLinkOut } from "../../../../../src/server/features/backups/links.ts";
import { mirror, type MirrorResult } from "../../../../../src/server/features/backups/mirror.ts";
import { findCopies, ownFolder } from "../../../../../src/server/features/backups/place.ts";
import { PlaceFailure } from "../../../../../src/server/features/backups/problems.ts";
import { roleOf, syncedRootOf } from "../../../../../src/server/features/backups/protection.ts";
import { holdsNothing, isGone, scanFolder } from "../../../../../src/server/features/backups/scan.ts";
import { put, read, tempFolder } from "./disk.ts";

let root = "";
let remove: () => Promise<void>;
beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  // The temporary folder of a Mac is a link, and the backups work with real paths only.
  root = await realpath(root);
});
afterEach(() => remove());

const onMac = process.platform === "darwin";

test("a file that iCloud keeps only online now is not gone", async () => {
  await writeFile(join(root, ".report.pdf.icloud"), "");
  expect(await isGone(root, "report.pdf")).toBe(false);
  expect(await isGone(root, "other.pdf")).toBe(true);
});

test.if(onMac)("such a file says that it has no current copy", async () => {
  await put(root, { "a.md": "x", "old/.report.pdf.icloud": "" });
  const scan = await scanFolder(root);
  expect([...scan.files.keys()]).toEqual(["a.md"]);
  expect(scan.unread).toEqual(["old/report.pdf"]);
});

test("the small files that a Mac adds on other disks stay out, only on a Mac", () => {
  expect(isJunkFile("._notes.md", "darwin")).toBe(true);
  expect(isJunkFile("._notes.md", "linux")).toBe(false);
});

test("Documents and iCloud Drive are one cloud, and a .nosync folder is not in it", () => {
  const drive = "/Users/ana/Library/Mobile Documents/com~apple~CloudDocs";
  const synced = [
    { program: "icloud", path: "/Users/ana/Documents" },
    { program: "icloud", path: drive },
  ] as const;
  const around = { windows: false, synced, places: [] };
  const place = { kind: "folder", path: drive, disk: "disk:disk0" } as const;
  expect(roleOf({ path: "/Users/ana/Documents/Agents/Class", linksOut: false }, place, around)).toBe("chats");
  expect(roleOf({ path: "/Users/ana/Agents/Class", linksOut: false }, place, around)).toBe("whole");
  expect(syncedRootOf("/Users/ana/Documents/Big.nosync/Class", synced, false)).toBeNull();
});

// The older disks of a Mac (HFS+) write an accent in another way than the program gave it.
test.if(onMac)(
  "on an older Mac disk, a file with an accent is copied once, and found again",
  async () => {
    const image = join(root, "old.dmg");
    const disk = join(root, "disk");
    await mkdir(disk);
    const hdiutil = (...words: string[]): number => Bun.spawnSync(["hdiutil", ...words]).exitCode;
    expect(hdiutil("create", "-size", "40m", "-fs", "HFS+", "-volname", "AgentHubOld", image)).toBe(0);
    expect(hdiutil("attach", image, "-mountpoint", disk, "-nobrowse")).toBe(0);
    try {
      const source = join(root, "Agent");
      const target = join(disk, "copy");
      await put(source, { "caf\u00e9/ni\u00f1o.md": "one", "plain.md": "two" });
      const pass = async (): Promise<MirrorResult> =>
        mirror(source, target, await scanFolder(source), { work: join(disk, "work") });
      expect(await pass()).toMatchObject({ copied: 2, removed: 0, skipped: [] });
      // The disk did change the name.
      expect((await readdir(target)).some((name) => name === "cafe\u0301")).toBe(true);
      expect(await pass()).toMatchObject({ copied: 0, removed: 0, skipped: [] });
      await rm(join(source, "caf\u00e9", "ni\u00f1o.md"));
      expect(await pass()).toMatchObject({ copied: 0, removed: 1 });
      expect(Object.keys(await read(target))).toEqual(["plain.md"]);
    } finally {
      hdiutil("detach", disk, "-force");
    }
  },
  60_000,
);

test.if(onMac)("a locked file is copied, and a later change of it too", async () => {
  const source = join(root, "Agent");
  const target = join(root, "copy");
  await put(source, { "locked.md": "one" });
  const file = join(source, "locked.md");
  const lock = (flag: string, path: string): number => Bun.spawnSync(["chflags", flag, path]).exitCode;
  const pass = async (): Promise<MirrorResult> =>
    mirror(source, target, await scanFolder(source), { work: join(root, "work") });
  try {
    expect(lock("uchg", file)).toBe(0);
    expect(await pass()).toMatchObject({ copied: 1, skipped: [] });
    lock("nouchg", file);
    await writeFile(file, "two!");
    lock("uchg", file);
    expect(await pass()).toMatchObject({ copied: 1, skipped: [] });
    expect(await read(target)).toEqual({ "locked.md": "two!" });
  } finally {
    for (const path of [file, join(target, "locked.md")]) lock("nouchg", path);
  }
});

test("an agent that holds a .nosync folder is not whole in iCloud", async () => {
  await put(root, { "Class/a.md": "x", "Class/videos.nosync/film.mov": "y", "Gym/a.md": "x" });
  expect(await hasLinkOut(join(root, "Class"), root, "icloud")).toBe(true);
  expect(await hasLinkOut(join(root, "Gym"), root, "icloud")).toBe(false);
  // Dropbox sends such a folder like any other.
  expect(await hasLinkOut(join(root, "Class"), root, "dropbox")).toBe(false);
});

test.if(process.platform !== "win32")("a link to a .nosync folder is not in iCloud either", async () => {
  await put(root, { "videos.nosync/film.mov": "y", "photos/a.jpg": "z", "Class/a.md": "x", "Gym/a.md": "x" });
  await symlink(join(root, "videos.nosync"), join(root, "Class", "videos"));
  await symlink(join(root, "photos"), join(root, "Gym", "photos"));
  expect(await hasLinkOut(join(root, "Class"), root, "icloud")).toBe(true);
  expect(await hasLinkOut(join(root, "Gym"), root, "icloud")).toBe(false);
});

test("a record that iCloud moved away never starts a second copy", async () => {
  const at = join(root, "Agent Hub Backup", ".agent-hub");
  await put(at, { ".Class.json.icloud": "" });
  await mkdir(join(root, "Agent Hub Backup", "Class"), { recursive: true });
  const failure: unknown = await ownFolder(root, "some-id").catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(PlaceFailure);
  expect((failure as PlaceFailure).reason).toBe("offline");
});

test("a record that iCloud moved away stops no other agent, and no list", async () => {
  const at = join(root, "Agent Hub Backup");
  const record = {
    id: "gym-id",
    name: "Gym",
    color: "teal",
    icon: "bot",
    engine: null,
    copiedAt: null,
    historyAt: null,
  };
  await put(join(at, ".agent-hub"), { ".Class.json.icloud": "", "Gym.json": JSON.stringify(record) });
  await mkdir(join(at, "Class"));
  await mkdir(join(at, "Gym"));
  expect(await ownFolder(root, "gym-id")).toBe("Gym");
  expect((await findCopies(at)).map((copy) => copy.folder).sort()).toEqual(["Class", "Gym"]);
});

test("a folder with files that cannot be read now is not an empty one", () => {
  const none = { files: new Map(), folders: new Set<string>(), unread: [], away: [] };
  expect(holdsNothing(none)).toBe(true);
  expect(holdsNothing({ ...none, unread: ["memory/a.md"] })).toBe(false);
  // Only a link to something that is not there: a restore fills such a folder.
  expect(holdsNothing({ ...none, away: ["memory"] })).toBe(true);
});
