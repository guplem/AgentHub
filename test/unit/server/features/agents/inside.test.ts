import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import nodePath, { join } from "node:path";
import { insidePath, realInside } from "../../../../../src/server/features/agents/inside.ts";

describe("insidePath on Linux", () => {
  const root = "/home/ana/Agents/Gym";
  const api = nodePath.posix;

  test("keeps a path inside the folder, with spaces and accents", () => {
    expect(insidePath(root, "exports/Menú de la semana.md", api)).toBe(
      `${root}/exports/Menú de la semana.md`,
    );
    expect(insidePath(root, "", api)).toBe(root);
    expect(insidePath(root, "./memory//notes.md", api)).toBe(`${root}/memory/notes.md`);
    expect(insidePath(root, "memory\\notes.md", api)).toBe(`${root}/memory/notes.md`);
  });

  test.each([
    "..",
    "../Other/AGENTS.md",
    "memory/../../Other",
    "..\\Other",
    "/etc/passwd",
    "\\\\server\\share\\file",
    "//server/share",
    "C:/Windows/win.ini",
    "c:secret.txt",
    "file.txt:stream",
    "bad\0name",
  ])("refuses %p", (path) => {
    expect(insidePath(root, path, api)).toBeNull();
  });
});

describe("insidePath on Windows", () => {
  const root = "C:\\Users\\Ana\\Documents\\Agents\\Gym";
  const api = nodePath.win32;

  test("keeps a path inside the folder", () => {
    expect(insidePath(root, "exports/Factura 1.pdf", api)).toBe(`${root}\\exports\\Factura 1.pdf`);
    expect(insidePath(root, "skills\\plan\\SKILL.md", api)).toBe(`${root}\\skills\\plan\\SKILL.md`);
  });

  test.each([
    "..\\..\\Other",
    "C:\\Windows\\win.ini",
    "D:file.txt",
    "\\\\server\\share\\x",
    "\\Windows",
    "exports\\..\\..\\x",
    "AGENTS.md:hidden",
  ])("refuses %p", (path) => {
    expect(insidePath(root, path, api)).toBeNull();
  });
});

describe("realInside", () => {
  let base = "";
  let root = "";
  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "agenthub-inside-"));
    root = join(base, "Agent");
    await mkdir(join(root, "exports"), { recursive: true });
    await writeFile(join(root, "exports", "a.md"), "inside");
    await mkdir(join(base, "Secret"));
    await writeFile(join(base, "Secret", "keys.txt"), "outside");
    await symlink(join(base, "Secret"), join(root, "link-out"), "junction");
    await symlink(join(base, "Secret", "keys.txt"), join(root, "keys.txt"));
    await symlink(join(root, "exports"), join(root, "link-in"), "junction");
  });
  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  test("follows a link that stays inside the folder", async () => {
    expect(await realInside(root, "link-in/a.md")).toBe(join(root, "link-in", "a.md"));
  });

  test("refuses a link to a folder or a file outside", async () => {
    expect(await realInside(root, "link-out")).toBeNull();
    expect(await realInside(root, "link-out/keys.txt")).toBeNull();
    expect(await realInside(root, "keys.txt")).toBeNull();
  });

  test("refuses a path that does not exist", async () => {
    expect(await realInside(root, "exports/none.md")).toBeNull();
  });
});
