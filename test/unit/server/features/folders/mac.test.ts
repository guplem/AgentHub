import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hiddenOnMac, macPlaces } from "../../../../../src/server/features/folders/mac.ts";
import { isRefusedByMac } from "../../../../../src/server/platform/mac-facts.ts";

let root = "";
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "agenthub-macfolders-")));
});
afterEach(() => rm(root, { recursive: true, force: true }));

test.if(process.platform !== "win32")(
  "the disks and the cloud folders of a Mac are places to start from",
  async () => {
    const volumes = join(root, "Volumes");
    const home = join(root, "ana");
    await mkdir(join(volumes, "Copies"), { recursive: true });
    await mkdir(join(volumes, ".hidden"));
    // The disk of the computer shows there too, as a link to the top.
    await symlink("/", join(volumes, "Macintosh HD"));
    await mkdir(join(home, "Library/Mobile Documents/com~apple~CloudDocs"), { recursive: true });
    for (const name of ["OneDrive-Personal", "OneDrive-School", "GoogleDrive-ana@example.com", "Dropbox"])
      await mkdir(join(home, "Library/CloudStorage", name), { recursive: true });
    const places = await macPlaces(home, volumes);
    expect(places.map((place) => place.name)).toEqual([
      "iCloud Drive",
      "Dropbox",
      "Google Drive (ana@example.com)",
      "OneDrive (Personal)",
      "OneDrive (School)",
      "Copies",
    ]);
    expect(places.every((place) => place.kind === "drive")).toBe(true);
    expect(await macPlaces(join(root, "nobody"), join(root, "none"))).toEqual([]);
  },
);

test("the folders of the system stay out of the picker, and those of the person stay in", () => {
  const home = "/Users/ana";
  expect(hiddenOnMac(home, "Library", home)).toBe(true);
  expect(hiddenOnMac("/Users/ana/Documents", "Library", home)).toBe(false);
  for (const name of ["System", "Library", "private", "usr", "opt"])
    expect(hiddenOnMac("/", name, home)).toBe(true);
  for (const name of ["Users", "Volumes"]) expect(hiddenOnMac("/", name, home)).toBe(false);
  // Finder shows these as one file.
  expect(hiddenOnMac(home, "Notes.app", home)).toBe(true);
  expect(hiddenOnMac(home, "Photos Library.photoslibrary", home)).toBe(true);
});

test("a folder that the person refused has its own words, only on a Mac", () => {
  const error = Object.assign(new Error("no"), { code: "EPERM" });
  expect(isRefusedByMac(error, "darwin")).toBe(true);
  expect(isRefusedByMac(error, "linux")).toBe(false);
  expect(isRefusedByMac(Object.assign(new Error("no"), { code: "ENOENT" }), "darwin")).toBe(false);
});
