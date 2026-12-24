import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import {
  goodFolderName,
  hiddenOnWindows,
  listFolder,
  placesOf,
} from "../../../../../src/server/features/folders/browse.ts";
import { parseShellFolders, parseUserDirs } from "../../../../../src/server/features/folders/known.ts";
import { FolderListing } from "../../../../../src/shared/folders.ts";

let base = "";
let home = "";

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "agenthub-folders-"));
  home = join(base, "home");
  for (const folder of [
    "Documents/Agents",
    "Desktop",
    "Descargas",
    "música",
    ".hidden",
    "$Recycle",
    "10 b",
    "2 a",
  ]) {
    await mkdir(join(home, folder), { recursive: true });
  }
  await writeFile(join(home, "notes.txt"), "a file, not a folder");
});
afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

test("Windows hides its own folders only where it keeps them", () => {
  const person = "C:\\Users\\Ana";
  expect(hiddenOnWindows("C:\\", "Windows", person)).toBe(true);
  expect(hiddenOnWindows("D:\\", "recovery", person)).toBe(true);
  expect(hiddenOnWindows("c:\\users\\ana", "AppData", person)).toBe(true);
  expect(hiddenOnWindows(person, "ntuser.dat", person)).toBe(true);
  // The person made these.
  expect(hiddenOnWindows(`${person}\\Documents`, "Templates", person)).toBe(false);
  expect(hiddenOnWindows("D:\\School", "Windows", person)).toBe(false);
});

describe("listFolder", () => {
  test("starts at home, lists only visible folders, sorted as a person expects", async () => {
    const listing = await listFolder({ home }, null);
    expect(listing.path).toBe(home);
    expect(listing.name).toBe("home");
    expect(listing.parent).toBeNull();
    expect(listing.folders.map((folder) => folder.name)).toEqual([
      "2 a",
      "10 b",
      "Descargas",
      "Desktop",
      "Documents",
      "música",
    ]);
    expect(listing.folders[0]?.path).toBe(join(home, "2 a"));
  });

  test("offers home, Documents, Desktop and Downloads, and no drives in a replaced home", async () => {
    expect(await placesOf({ home })).toEqual([
      { kind: "home", path: home, name: "" },
      { kind: "documents", path: join(home, "Documents"), name: "" },
      { kind: "desktop", path: join(home, "Desktop"), name: "" },
      { kind: "downloads", path: join(home, "Descargas"), name: "" },
    ]);
  });

  test("stays inside a replaced home, and refuses a relative path", async () => {
    expect((await listFolder({ home }, home)).parent).toBeNull();
    for (const path of [base, "/", "Documents"]) {
      expect(String(await listFolder({ home }, path).catch((error: unknown) => error))).toContain(
        "folder-missing",
      );
    }
  });

  test("finds Documents in OneDrive when the home has none", async () => {
    const other = join(base, "other");
    await mkdir(join(other, "OneDrive", "Documents"), { recursive: true });
    expect((await placesOf({ home: other })).map((place) => place.path)).toEqual([
      other,
      join(other, "OneDrive", "Documents"),
    ]);
  });

  test("has no parent at the top of the disk", async () => {
    const top = await listFolder({ home: null }, process.platform === "win32" ? "C:\\" : "/");
    expect(top.parent).toBeNull();
  });

  test("refuses a folder that does not exist, or a file", async () => {
    expect(
      String(await listFolder({ home }, join(home, "nowhere")).catch((error: unknown) => error)),
    ).toContain("folder-missing");
    expect(
      String(await listFolder({ home }, join(home, "notes.txt")).catch((error: unknown) => error)),
    ).toContain("folder-missing");
  });
});

test("reads the folders that a Linux desktop names in its own language", () => {
  const text =
    '# comment\nXDG_DESKTOP_DIR="$HOME/Escritorio"\nXDG_DOCUMENTS_DIR="$HOME/Documentos"\nXDG_DOWNLOAD_DIR="/mnt/data/Baixades"\nXDG_MUSIC_DIR="$HOME"\n';
  expect(parseUserDirs(text, "/home/ana")).toEqual({
    documents: "/home/ana/Documentos",
    desktop: "/home/ana/Escritorio",
    downloads: "/mnt/data/Baixades",
  });
  expect(parseUserDirs("", "/home/ana")).toEqual({ documents: null, desktop: null, downloads: null });
});

test("reads the folders that Windows names, also when OneDrive moved them", () => {
  const text = [
    "",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders",
    "    Desktop    REG_SZ    C:\\Users\\Ana\\OneDrive - Escola\\Escriptori",
    "    Personal    REG_SZ    C:\\Users\\Ana\\OneDrive - Escola\\Documents",
    "    {374DE290-123F-4565-9164-39C4925E467B}    REG_SZ    C:\\Users\\Ana\\Downloads",
    "    My Music    REG_SZ    C:\\Users\\Ana\\Music",
    "",
  ].join("\r\n");
  expect(parseShellFolders(text)).toEqual({
    documents: "C:\\Users\\Ana\\OneDrive - Escola\\Documents",
    desktop: "C:\\Users\\Ana\\OneDrive - Escola\\Escriptori",
    downloads: "C:\\Users\\Ana\\Downloads",
  });
});

test.each([
  ["Clases de 4.º B", true],
  ["Taxes 2026", true],
  ["a/b", false],
  ["a\\b", false],
  ["what?", false],
  ["ends with dot.", false],
  [" leading space", false],
  ["..", false],
  ["CON", false],
  ["aux.txt", false],
  ["", false],
])("goodFolderName(%p) is %p", (name, good) => {
  expect(goodFolderName(name)).toBe(good);
});

describe("the routes", () => {
  let app: RunningApp;
  let demoHome = "";
  beforeAll(async () => {
    demoHome = await mkdtemp(join(tmpdir(), "agenthub-folders-demo-"));
    app = await startApp({
      env: { AGENTHUB_HOME: demoHome, AGENTHUB_PORT: "0", AGENTHUB_ENGINE: "fake" },
      demo: true,
    });
  });
  afterAll(async () => {
    await app.stop();
    await rm(demoHome, { recursive: true, force: true });
  });

  test("the demo picker starts in an invented computer inside the demo home", async () => {
    const listing = FolderListing.parse(await (await fetch(`${app.url}/api/folders`)).json());
    expect(listing.path).toBe(join(demoHome, "Computer"));
    expect(listing.folders.map((folder) => folder.name)).toContain("Documents");
    expect(listing.places.map((place) => place.kind)).toEqual(["home", "documents", "desktop", "downloads"]);
    expect(listing.parent).toBeNull();
  });

  test("opens a folder by its path, and makes a new folder in it", async () => {
    const documents = join(demoHome, "Computer", "Documents");
    const opened = FolderListing.parse(
      await (
        await fetch(`${app.url}/api/folders?${new URLSearchParams({ path: documents }).toString()}`)
      ).json(),
    );
    expect(opened.folders.map((folder) => folder.name)).toContain("Agents");
    const made = await fetch(`${app.url}/api/folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent: documents, name: "Mis recetas" }),
    });
    expect(made.status).toBe(200);
    const listing = FolderListing.parse(await made.json());
    expect(listing.path).toBe(join(documents, "Mis recetas"));
    expect((await stat(listing.path)).isDirectory()).toBe(true);
    const again = await fetch(`${app.url}/api/folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent: documents, name: "Mis recetas" }),
    });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "already-exists" });
  });

  test("a bad name and a missing folder say so", async () => {
    const bad = await fetch(`${app.url}/api/folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent: join(demoHome, "Computer"), name: "a/b" }),
    });
    expect(await bad.json()).toEqual({ error: "bad-name" });
    const missing = await fetch(`${app.url}/api/folders?path=${encodeURIComponent(join(demoHome, "none"))}`);
    expect(missing.status).toBe(404);
    const outside = await fetch(`${app.url}/api/folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent: demoHome, name: "Escaped" }),
    });
    expect(await outside.json()).toEqual({ error: "folder-missing" });
  });
});
