import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { goodFolderName, listFolder, placesOf } from "../../../../../src/server/features/folders/browse.ts";
import { FolderListing } from "../../../../../src/shared/folders.ts";

let base = "";
let home = "";

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "agenthub-folders-"));
  home = join(base, "home");
  for (const folder of ["Documents/Agents", "Desktop", "música", ".hidden", "$Recycle", "10 b", "2 a"]) {
    await mkdir(join(home, folder), { recursive: true });
  }
  await writeFile(join(home, "notes.txt"), "a file, not a folder");
});
afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

describe("listFolder", () => {
  test("starts at home, lists only visible folders, sorted as a person expects", async () => {
    const listing = await listFolder({ home }, null);
    expect(listing.path).toBe(home);
    expect(listing.name).toBe("home");
    expect(listing.parent).toBe(base);
    expect(listing.folders.map((folder) => folder.name)).toEqual([
      "2 a",
      "10 b",
      "Desktop",
      "Documents",
      "música",
    ]);
    expect(listing.folders[0]?.path).toBe(join(home, "2 a"));
  });

  test("offers home, Documents and Desktop, and no drives in a replaced home", async () => {
    expect(await placesOf({ home })).toEqual([
      { kind: "home", path: home, name: "" },
      { kind: "documents", path: join(home, "Documents"), name: "" },
      { kind: "desktop", path: join(home, "Desktop"), name: "" },
    ]);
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
    const top = await listFolder({ home }, process.platform === "win32" ? "C:\\" : "/");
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
    expect(listing.places.map((place) => place.kind)).toEqual(["home", "documents", "desktop"]);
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
      body: JSON.stringify({ parent: demoHome, name: "a/b" }),
    });
    expect(await bad.json()).toEqual({ error: "bad-name" });
    const missing = await fetch(`${app.url}/api/folders?path=${encodeURIComponent(join(demoHome, "none"))}`);
    expect(missing.status).toBe(404);
  });
});
