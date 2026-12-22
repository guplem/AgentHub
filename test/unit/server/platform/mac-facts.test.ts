import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { macClouds, ownFolderOf } from "../../../../src/server/platform/cloud-folders.ts";
import type { RunCommand } from "../../../../src/server/platform/command.ts";
import {
  deviceOf,
  iCloudDriveIsOn,
  iCloudFolders,
  macDiskOf,
} from "../../../../src/server/platform/mac-facts.ts";
import { mayBeOneDisk } from "../../../../src/server/platform/windows-facts.ts";

let root = "";
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "agenthub-mac-")));
});
afterEach(() => rm(root, { recursive: true, force: true }));

// A Mac that answers each command, by a part of its words. Null: the command fails.
const mac =
  (answers: Readonly<Record<string, string | null>>): RunCommand =>
  (argv) => {
    const words = argv.join(" ");
    const found = Object.entries(answers).find(([part]) => words.includes(part))?.[1] ?? null;
    return Promise.resolve({ exitCode: found === null ? 1 : 0, stdout: found ?? "", stderr: "" });
  };
const df = (device: string, at: string): string =>
  `Filesystem 512-blocks Used Available Capacity Mounted on\n${device} 680902576 21993664 217530576 10% ${at}\n`;
const apfs = (store: string): string =>
  JSON.stringify({ ParentWholeDisk: "disk3", APFSPhysicalStores: [{ APFSPhysicalStore: store }] });
const partOf = (disk: string, bus = "USB"): string =>
  JSON.stringify({ ParentWholeDisk: disk, BusProtocol: bus });

test("the device of a path is read, also with spaces around it", () => {
  expect(deviceOf(df("/dev/disk3s5", "/Volumes/My disk"))).toBe("/dev/disk3s5");
  expect(deviceOf(df("//ana@nas/My copies", "/Volumes/My copies"))).toBe("//ana@nas/My copies");
  expect(deviceOf("nonsense")).toBeNull();
});

test("two volumes of one real disk are one disk, and an outside disk is another", async () => {
  const run = mac({
    "df -P /Users/ana": df("/dev/disk3s5", "/System/Volumes/Data"),
    "df -P /Volumes/Second": df("/dev/disk3s7", "/Volumes/Second"),
    "df -P /Volumes/Stick": df("/dev/disk5s1", "/Volumes/Stick"),
    "/dev/disk3s": apfs("disk0s2"),
    "/dev/disk0s2": partOf("disk0", "Apple Fabric"),
    "/dev/disk5s1": partOf("disk5"),
  });
  const main = await macDiskOf("/Users/ana", run);
  expect(main).toBe("disk:disk0");
  expect(mayBeOneDisk(main, await macDiskOf("/Volumes/Second", run))).toBe(true);
  expect(mayBeOneDisk(main, await macDiskOf("/Volumes/Stick", run))).toBe(false);
});

test("a disk image, a silent Mac and a volume on two disks never count as another disk", async () => {
  const main = "disk:disk0";
  const image = mac({
    "df -P": df("/dev/disk7s1", "/Volumes/Image"),
    "/dev/disk7s1": partOf("disk7", "Disk Image"),
  });
  // An APFS volume in an image: only its store tells.
  const deepImage = mac({
    "df -P": df("/dev/disk8s1", "/Volumes/Image"),
    "/dev/disk8s1": apfs("disk7s1"),
    "/dev/disk7s1": partOf("disk7", "Disk Image"),
  });
  const two = mac({
    "df -P": df("/dev/disk3s1", "/Volumes/Two"),
    "/dev/disk3s1": JSON.stringify({
      ParentWholeDisk: "disk3",
      APFSPhysicalStores: [{ APFSPhysicalStore: "disk0s2" }, { APFSPhysicalStore: "disk1s2" }],
    }),
  });
  for (const run of [image, deepImage, two, mac({})])
    expect(mayBeOneDisk(main, await macDiskOf("/Volumes/X", run))).toBe(true);
});

test("a network folder is another place, whoever opened it", async () => {
  const at = (device: string): Promise<string | null> => macDiskOf("/x", mac({ "df -P": df(device, "/x") }));
  expect(await at("//ana@NAS/copies")).toBe("network");
  // Two folders can be on one server, which has more than one name.
  expect(await at("//nas.local/agents")).toBe("network");
  expect(await at("map auto_home")).toBeNull();
});

const account = (enabled: unknown): string =>
  JSON.stringify({ Accounts: [{ Services: [{ Name: "MOBILE_DOCUMENTS", Enabled: enabled }] }] });

test("an account whose other services say nothing about themselves still tells about iCloud Drive", () => {
  const text = JSON.stringify({
    Accounts: [{ Services: [{ Name: "FAMILY" }, { Name: "MOBILE_DOCUMENTS", Enabled: true }] }, {}],
  });
  expect(iCloudDriveIsOn(text)).toBe(true);
});

test("the folder that a cloud program left behind after a new sign-in is not online", async () => {
  const storage = join(root, "Library", "CloudStorage");
  for (const name of ["GoogleDrive-ana@example.com", "GoogleDrive-ana@example.com (9-9-24 10:05)"])
    await mkdir(join(storage, name), { recursive: true });
  await mkdir(join(storage, "OneDrive-Acme(Spain)"));
  const report = await macClouds(root, mac({ ps: "Google Drive\nOneDrive\n", defaults: "{}" }));
  expect(report.onedrive).toEqual([join(storage, "OneDrive-Acme(Spain)")]);
  expect(report["google-drive"]).toEqual([join(storage, "GoogleDrive-ana@example.com")]);
});

test("iCloud Drive counts only when it is on", async () => {
  expect(iCloudDriveIsOn(account(true))).toBe(true);
  expect(iCloudDriveIsOn(account(false))).toBe(false);
  expect(iCloudDriveIsOn("{}")).toBe(false);
  const drive = join(root, "Library", "Mobile Documents", "com~apple~CloudDocs");
  expect(await iCloudFolders(root, mac({ defaults: account(true) }))).toEqual([drive]);
  expect(await iCloudFolders(root, mac({ defaults: account(false), xattr: "1" }))).toEqual([]);
  // Nobody can tell: the last answer stays.
  expect(await iCloudFolders(root, mac({}))).toBeNull();
});

test("Documents counts as online only when macOS marks that folder", async () => {
  const run = mac({ defaults: account(true), [`desktop ${join(root, "Documents")}`]: "1" });
  expect(await iCloudFolders(root, run)).toContain(join(root, "Documents"));
  expect(await iCloudFolders(root, run)).not.toContain(join(root, "Desktop"));
});

test("a program that does not run keeps nothing online for sure", async () => {
  const storage = join(root, "Library", "CloudStorage");
  for (const name of ["GoogleDrive-ana@example.com", "OneDrive-Personal", "Dropbox", "Other-x"])
    await mkdir(join(storage, name), { recursive: true });
  const report = await macClouds(root, mac({ ps: "Finder\nGoogle Drive\nOneDrive\n", defaults: "{}" }));
  expect(report["google-drive"]).toEqual([join(storage, "GoogleDrive-ana@example.com")]);
  expect(report.onedrive).toEqual([join(storage, "OneDrive-Personal")]);
  expect(report.dropbox).toBeNull();
  expect(report.icloud).toEqual([]);
});

test("the person's own folder of Google Drive takes the agents, not the top of it", async () => {
  const top = join(root, "GoogleDrive-ana@example.com");
  await mkdir(join(top, "Mi unidad"), { recursive: true });
  await mkdir(join(top, "Unidades compartidas"));
  await writeFile(join(top, ".hidden"), "");
  expect(await ownFolderOf(top, "darwin")).toBe(join(top, "Mi unidad"));
  // On Linux such a name is an ordinary folder of the person.
  expect(await ownFolderOf(top, "linux")).toBe(top);
  expect(await ownFolderOf(join(root, "Dropbox"), "darwin")).toBe(join(root, "Dropbox"));
});

// The real Mac: a disk image lives on the disk of the computer.
test.if(process.platform === "darwin")(
  "this Mac names its disk, and not the one of an image",
  async () => {
    expect(await macDiskOf(homedir())).toMatch(/^disk:disk\d+$/);
    const image = join(root, "image.dmg");
    const at = join(root, "image");
    await mkdir(at);
    const hdiutil = (...words: string[]): number => Bun.spawnSync(["hdiutil", ...words]).exitCode;
    expect(hdiutil("create", "-size", "40m", "-fs", "APFS", "-volname", "AgentHubTest", image)).toBe(0);
    expect(hdiutil("attach", image, "-mountpoint", at, "-nobrowse")).toBe(0);
    try {
      expect(await macDiskOf(at)).toBeNull();
    } finally {
      hdiutil("detach", at, "-force");
    }
  },
  60_000,
);
