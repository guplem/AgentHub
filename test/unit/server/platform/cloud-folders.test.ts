import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  driveFolders,
  driveMounts,
  isDrive,
  linuxClouds,
  dropboxPaths,
  mirroredDrives,
  mountedClouds,
  oneDriveSyncDir,
  windowsClouds,
  type CloudReport,
} from "../../../../src/server/platform/cloud-folders.ts";
import { remember } from "../../../../src/server/features/backups/surroundings.ts";
import { mountOf, parseMounts } from "../../../../src/server/platform/mounts.ts";
import {
  mayBeOneDisk,
  parseFacts,
  readWindowsFacts,
  windowsDiskOf,
  type WindowsFacts,
} from "../../../../src/server/platform/windows-facts.ts";

let root = "";
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "agenthub-clouds-")));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("reads the folders of Dropbox, one for each account, and an error from a broken file", () => {
  const text = JSON.stringify({
    personal: { path: "C:\\Users\\Ana\\Dropbox", host: 1 },
    business: { path: "C:\\Users\\Ana\\Dropbox (Escola)" },
    odd: { host: 2 },
  });
  expect(dropboxPaths(text)).toEqual(["C:\\Users\\Ana\\Dropbox", "C:\\Users\\Ana\\Dropbox (Escola)"]);
  expect(dropboxPaths("{}")).toEqual([]);
  expect(() => dropboxPaths("{")).toThrow();
});

test("reads the folder of the OneDrive program for Linux", () => {
  expect(oneDriveSyncDir('# sync_dir = "~/Old"\nsync_dir = "~/Mi nube"\n', "/home/ana")).toBe(
    "/home/ana/Mi nube",
  );
  expect(oneDriveSyncDir('sync_dir = "/datos/nube"', "/home/ana")).toBe("/datos/nube");
  expect(oneDriveSyncDir("", "/home/ana")).toBe("/home/ana/OneDrive");
});

test("reads where Google Drive shows its files: a letter or a folder", () => {
  const settings = (path: string): string =>
    JSON.stringify({ per_account_preferences: [{ key: "1", value: { mount_point_path: path } }] });
  expect(driveMounts(settings("g"))).toEqual(["G:\\"]);
  expect(driveMounts(settings("G:\\"))).toEqual(["G:\\"]);
  expect(driveMounts(settings("C:\\Users\\Ana\\Google"))).toEqual(["C:\\Users\\Ana\\Google"]);
  expect(driveMounts("no")).toEqual([]);
});

test("the person's own Google Drive comes first, and hidden folders stay out", () => {
  const names = [".shortcut-targets-by-id", "$RECYCLE.BIN", "Compartidas", "Mi unidad"];
  expect(driveFolders(names)).toEqual(["Mi unidad", "Compartidas"]);
  expect(isDrive(names)).toBe(true);
  // A USB stick that has the letter now.
  expect(isDrive(["Fotos", "System Volume Information"])).toBe(false);
});

test("reads the mirrored folders from a copy of Google Drive's list", async () => {
  const file = join(root, "root_preference_sqlite.db");
  const database = new Database(file);
  database.run("CREATE TABLE roots (is_my_drive INTEGER, last_seen_absolute_path TEXT)");
  database.run("INSERT INTO roots VALUES (1, ?), (1, NULL), (0, 'C:\\Fotos')", [
    "\\\\?\\C:\\Users\\Ana\\Mi unidad",
  ]);
  database.close();
  expect(await mirroredDrives(file)).toEqual(["C:\\Users\\Ana\\Mi unidad"]);
  expect(await mirroredDrives(join(root, "none.db"))).toEqual([]);
  await writeFile(join(root, "bad.db"), "not a database");
  expect(mirroredDrives(join(root, "bad.db"))).rejects.toThrow();
});

const mountinfo = [
  "22 1 8:2 / / rw,relatime shared:1 - ext4 /dev/sda2 rw",
  "40 22 8:17 / /media/ana/Mi\\040disco rw shared:2 - exfat /dev/sdb1 rw",
  "41 22 0:50 / /home/ana/OneDrive rw - fuse.onedriver onedriver rw",
  "42 22 0:51 / /mnt/nas rw - cifs //nas/ana rw",
].join("\n");

test("reads the mounts of Linux, and finds the one that holds a path", () => {
  const mounts = parseMounts(mountinfo);
  expect(mounts).toHaveLength(4);
  expect(mountOf("/media/ana/Mi disco/Copias", mounts)?.source).toBe("/dev/sdb1");
  expect(mountOf("/media/ana/Mi disco viejo", mounts)?.source).toBe("/dev/sda2");
  expect(mountOf("/mnt/nas", mounts)?.type).toBe("cifs");
  expect(mountedClouds(mounts)).toEqual([{ program: "onedrive", path: "/home/ana/OneDrive" }]);
});

test("Windows: two letters of one disk are one disk, and a network folder is another", () => {
  const facts = parseFacts(
    JSON.stringify({
      oneDrive: ["C:\\Users\\José\\OneDrive"],
      driveFs: null,
      drives: [
        { letter: "C:", type: 3, disks: ["Disk #0"] },
        { letter: "D:", type: 3, disks: ["Disk #0"] },
        { letter: "E:", type: 2, disks: ["Disk #1"] },
        { letter: "Z:", type: 4, disks: [] },
      ],
    }),
  );
  expect(facts.oneDrive).toEqual(["C:\\Users\\José\\OneDrive"]);
  expect(facts.driveFs).toEqual([]);
  const disk = (path: string): string | null => windowsDiskOf(path, facts);
  expect(disk("c:\\Users")).toBe(disk("D:\\Copias"));
  expect(disk("E:\\")).not.toBe(disk("C:\\"));
  expect(disk("Z:\\Ana")).toBe("out:Z:");
  expect(disk("\\\\NAS\\ana\\x")).toBe("network:\\\\nas\\ana\\");
  // Windows does not tell the disk of D:, so it may be the one of C:.
  const bare = parseFacts(
    JSON.stringify({
      drives: [
        { letter: "C:", type: 3, disks: ["Disk #0"] },
        { letter: "D:", type: 3, disks: [] },
        { letter: "E:", type: 2, disks: [] },
        { letter: "F:", type: 3, disks: ["Disk #1"] },
      ],
    }),
  );
  const may = (a: string, b: string): boolean =>
    mayBeOneDisk(windowsDiskOf(`${a}\\x`, bare), windowsDiskOf(`${b}\\x`, bare));
  expect(may("C:", "D:")).toBe(true);
  expect(may("D:", "E:")).toBe(false);
  // The drive that Google Drive makes has no disk. It says nothing about the others.
  expect(may("C:", "F:")).toBe(false);
  expect(may("C:", "Q:")).toBe(true);
  expect(windowsDiskOf("Q:\\x", bare)).toBeNull();
  expect(() => parseFacts("nonsense")).toThrow();
});

const windows = (change: Partial<WindowsFacts>): WindowsFacts => ({
  oneDrive: [],
  driveFs: [],
  drives: [],
  running: ["OneDrive", "GoogleDriveFS", "Dropbox"],
  ...change,
});

test("a program counts while it runs, and nobody can tell before it starts", async () => {
  const env = { APPDATA: join(root, "a"), LOCALAPPDATA: join(root, "b") };
  await mkdir(join(root, "a", "Dropbox"), { recursive: true });
  const info = join(root, "a", "Dropbox", "info.json");
  await writeFile(info, JSON.stringify({ personal: { path: "C:\\Dropbox" } }));
  const none = { "google-drive": [], onedrive: [], dropbox: ["C:\\Dropbox"] };
  expect(await windowsClouds(env, windows({}))).toEqual(none);
  const later = windows({ running: [], oneDrive: ["C:\\OneDrive"] });
  expect(await windowsClouds(env, later)).toEqual({ "google-drive": [], onedrive: null, dropbox: null });
  await writeFile(info, "{ half");
  expect((await windowsClouds(env, windows({}))).dropbox).toBeNull();
});

test("a Google Drive that is not there yet is unknown, and another disk with its letter is none", async () => {
  const mount = join(root, "G");
  const settings = { per_account_preferences: [{ key: "1", value: { mount_point_path: mount } }] };
  const facts = windows({ driveFs: [JSON.stringify(settings)] });
  const drive = async (): Promise<unknown> => (await windowsClouds({}, facts))["google-drive"];
  expect(await drive()).toBeNull();
  await mkdir(mount);
  expect(await drive()).toBeNull();
  await mkdir(join(mount, "Fotos"));
  expect(await drive()).toEqual([]);
  await mkdir(join(mount, "La meva unitat"));
  expect(await drive()).toEqual([join(mount, "La meva unitat"), join(mount, "Fotos")]);
});

test.if(process.platform === "linux")(
  "on Linux, OneDrive counts after a sign-in, while it runs",
  async () => {
    await mkdir(join(root, ".config", "onedrive"), { recursive: true });
    const mine = async (...running: string[]): Promise<unknown> =>
      (await linuxClouds(root, () => Promise.resolve(running))).onedrive;
    expect(await mine("onedrive")).toEqual([]);
    // Nothing is mounted now, which says nothing about later.
    expect((await linuxClouds(root, () => Promise.resolve([])))["google-drive"]).toBeNull();
    await writeFile(join(root, ".config", "onedrive", "refresh_token"), "x");
    expect(await mine("onedrive")).toEqual([join(root, "OneDrive")]);
    expect(await mine("bash")).toBeNull();
  },
);

test("remembers a program that is not there for a while, but not for ever", () => {
  const at = (day: number): Date => new Date(Date.UTC(2026, 11, day));
  const report = (onedrive: readonly string[] | null): CloudReport => ({
    "google-drive": [],
    onedrive,
    dropbox: [],
  });
  const seen = remember({}, report(["/OneDrive"]), at(1));
  expect(seen).toEqual({ onedrive: { paths: ["/OneDrive"], seenAt: at(1).toISOString() } });
  expect(remember(seen, report(null), at(5))).toEqual(seen);
  expect(remember(seen, report(null), at(9))).toEqual({});
  // The person signed out.
  expect(remember(seen, report([]), at(2))).toEqual({});
});

test.if(process.platform === "win32")(
  "a real Windows answers without an administrator",
  async () => {
    const facts = await readWindowsFacts();
    const drive = facts.drives.find((each) => each.letter === "C:");
    expect(drive?.type).toBe(3);
    expect(windowsDiskOf("C:\\Users", facts)).not.toBeNull();
  },
  30_000,
);
