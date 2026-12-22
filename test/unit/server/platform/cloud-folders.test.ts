import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cloudFolders,
  driveFolders,
  driveMounts,
  dropboxPaths,
  mirroredDrives,
  mountedClouds,
  oneDriveSyncDir,
} from "../../../../src/server/platform/cloud-folders.ts";
import { mountOf, parseMounts } from "../../../../src/server/platform/mounts.ts";
import {
  noFacts,
  parseFacts,
  readWindowsFacts,
  windowsDiskOf,
} from "../../../../src/server/platform/windows-facts.ts";

let root = "";
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "agenthub-clouds-")));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test("reads the folders of Dropbox, one for each account, and nothing from a broken file", () => {
  const text = JSON.stringify({
    personal: { path: "C:\\Users\\Ana\\Dropbox", host: 1 },
    business: { path: "C:\\Users\\Ana\\Dropbox (Escola)" },
    odd: { host: 2 },
  });
  expect(dropboxPaths(text)).toEqual(["C:\\Users\\Ana\\Dropbox", "C:\\Users\\Ana\\Dropbox (Escola)"]);
  expect(dropboxPaths("{")).toEqual([]);
  expect(dropboxPaths("[]")).toEqual([]);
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
});

test("reads the mirrored folders from a copy of Google Drive's list", async () => {
  const file = join(root, "root_preference_sqlite.db");
  const database = new Database(file);
  database.run("CREATE TABLE roots (root_id INTEGER, last_seen_absolute_path TEXT)");
  database.run("INSERT INTO roots VALUES (1, ?), (2, NULL)", ["\\\\?\\C:\\Users\\Ana\\Mi unidad"]);
  database.close();
  expect(await mirroredDrives(file)).toEqual(["C:\\Users\\Ana\\Mi unidad"]);
  expect(await mirroredDrives(join(root, "none.db"))).toEqual([]);
  await writeFile(join(root, "bad.db"), "not a database");
  expect(await mirroredDrives(join(root, "bad.db"))).toEqual([]);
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
  expect(disk("Z:\\Ana")).toBe("Z:");
  expect(disk("\\\\NAS\\ana\\x")).toBe("network:\\\\nas\\ana\\");
  expect(windowsDiskOf("D:\\x", noFacts)).toBe("D:");
  expect(parseFacts("nonsense")).toEqual(noFacts);
});

test("a folder counts only when it is there, and once", async () => {
  const cloud = join(root, "OneDrive");
  await mkdir(cloud);
  const env = { APPDATA: join(root, "a"), LOCALAPPDATA: join(root, "b") };
  for (const folder of ["a", "b"]) {
    await mkdir(join(root, folder, "Dropbox"), { recursive: true });
    await writeFile(
      join(root, folder, "Dropbox", "info.json"),
      JSON.stringify({ personal: { path: join(root, "a") }, business: { path: join(root, "gone") } }),
    );
  }
  expect(await cloudFolders(env, { ...noFacts, oneDrive: [cloud, join(root, "old")] })).toEqual([
    { program: "onedrive", path: cloud },
    { program: "dropbox", path: join(root, "a") },
  ]);
});

test.if(process.platform === "linux")("on Linux, OneDrive counts only after a sign-in", async () => {
  await mkdir(join(root, "OneDrive"));
  await mkdir(join(root, ".config", "onedrive"), { recursive: true });
  const mine = async (): Promise<string[]> =>
    (await cloudFolders({}, null, root)).map((each) => each.path).filter((path) => path.startsWith(root));
  expect(await mine()).toEqual([]);
  await writeFile(join(root, ".config", "onedrive", "refresh_token"), "x");
  expect(await mine()).toEqual([join(root, "OneDrive")]);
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
