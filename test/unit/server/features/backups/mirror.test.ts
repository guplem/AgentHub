import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmod, copyFile, mkdir, readdir, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  mirror,
  sameFile,
  type MirrorOptions,
  type MirrorResult,
} from "../../../../../src/server/features/backups/mirror.ts";
import { PlaceFailure } from "../../../../../src/server/features/backups/problems.ts";
import { fullPath, scanFolder } from "../../../../../src/server/features/backups/scan.ts";
import { put, read, tempFolder } from "./disk.ts";

let root = "";
let source = "";
let target = "";
let remove: () => Promise<void>;

beforeEach(async () => {
  ({ path: root, remove } = await tempFolder());
  source = join(root, "Mis agentes", "Búsqueda de empleo");
  target = join(root, "disco", "copia");
  await mkdir(source, { recursive: true });
  await mkdir(target, { recursive: true });
});
afterEach(() => remove());

async function run(options: Partial<MirrorOptions> = {}): Promise<MirrorResult> {
  return mirror(source, target, await scanFolder(source), { work: join(root, "disco", "work"), ...options });
}

const failWith = (code: string): Promise<never> => Promise.reject(Object.assign(new Error(code), { code }));

test("copies every file, with accents, spaces and empty folders, and leaves no working file", async () => {
  await put(source, {
    "AGENTS.md": "Hola",
    "memory/año pasado/diseñador – notas.md": "ñ",
    ".claude/commands/tailor cv.md": "cv",
    "empty.txt": "",
  });
  await mkdir(join(source, "exports"));
  const result = await run();
  expect(result).toEqual({ copied: 4, removed: 0, skipped: [] });
  expect(await read(target)).toEqual(await read(source));
  expect((await scanFolder(target)).folders.has("exports")).toBe(true);
  expect(await readdir(join(root, "disco"))).toEqual(["copia"]);
});

test("copies only what changed, and removes what was deleted", async () => {
  await put(source, { "a.md": "one", "b.md": "two", "old/c.md": "three" });
  await run();
  await put(source, { "b.md": "TWO", "new.md": "four" });
  await rm(join(source, "old"), { recursive: true });
  const names: string[] = [];
  const result = await run({
    copy: async (from, to) => {
      names.push(from.split(/[\\/]/).at(-1) ?? "");
      await copyFile(from, to);
    },
  });
  expect(names.sort()).toEqual(["b.md", "new.md"]);
  expect(result.removed).toBe(1);
  expect(await read(target)).toEqual({ "a.md": "one", "b.md": "TWO", "new.md": "four" });
  expect(await readdir(target)).not.toContain("old");
  expect((await run()).copied).toBe(0);
});

test("leaves out what a program makes again, and never a person's own file", async () => {
  await put(source, {
    "node_modules/x/index.js": "x",
    "tool/.venv/pyvenv.cfg": "x",
    "tool/.venv/lib.py": "x",
    "tool/__pycache__/a.pyc": "x",
    ".git/config": "x",
    ".DS_Store": "x",
    "~$plan.docx": "x",
    "plan.docx": "mine",
    "dist/report.tmp": "mine",
    ".env": "mine",
    "notes.log": "mine",
  });
  await run();
  expect(await read(target)).toEqual({
    ".env": "mine",
    "dist/report.tmp": "mine",
    "notes.log": "mine",
    "plan.docx": "mine",
  });
  expect(await readdir(join(target, "tool"))).toEqual([]);
});

test("copies a name and a path far longer than the old limit of Windows", async () => {
  const deep = Array.from({ length: 6 }, (_, index) => `carpeta con un nombre muy largo número ${index}`);
  const path = `${deep.join("/")}/${"ñandú ".repeat(15)}fin.md`;
  await put(source, { [path]: "deep" });
  expect(fullPath(source, path).length).toBeGreaterThan(300);
  await run();
  expect(await read(target)).toEqual({ [path]: "deep" });
  await rm(fullPath(source, deep[0]), { recursive: true });
  await put(source, { "a.md": "a" });
  await run();
  expect(await read(target)).toEqual({ "a.md": "a" });
});

test("a rename that only changes capitals or a folder name leaves one file", async () => {
  await put(source, { "Notes/list.md": "one", "b.md": "two" });
  await run();
  await rename(join(source, "Notes"), join(source, "tmp"));
  await rename(join(source, "tmp"), join(source, "notes"));
  await rename(join(source, "b.md"), join(source, "B.md"));
  await run();
  expect(await read(target)).toEqual({ "B.md": "two", "notes/list.md": "one" });
});

test("a file takes the place of a folder, and a folder the place of a file", async () => {
  await put(source, { "a/b.md": "one", c: "two" });
  await run();
  await rm(join(source, "a"), { recursive: true });
  await rm(join(source, "c"));
  await put(source, { a: "file", "c/d.md": "inside" });
  await run();
  expect(await read(target)).toEqual({ a: "file", "c/d.md": "inside" });
});

test("a full disk fails the place, and keeps every earlier copy whole", async () => {
  await put(source, { "a.md": "good a", "b.md": "good b" });
  await run();
  await put(source, { "a.md": "new a", "z.md": "new z" });
  await rm(join(source, "b.md"));
  const failure = await run({
    copy: async (from, to) => {
      await writeFile(to, "ha");
      if (from.endsWith("z.md")) await failWith("ENOSPC");
      await copyFile(from, to);
    },
  }).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(PlaceFailure);
  expect((failure as PlaceFailure).reason).toBe("full");
  // The deleted file goes only after everything new has arrived.
  expect(await read(target)).toEqual({ "a.md": "new a", "b.md": "good b" });
  await run();
  expect(await read(target)).toEqual({ "a.md": "new a", "z.md": "new z" });
});

test("a crash in the middle of a file leaves the good copy, and the next copy cleans up", async () => {
  await put(source, { "a.md": "good" });
  await run();
  await put(source, { "a.md": "better" });
  const work = join(root, "disco", "work");
  await mkdir(work);
  await writeFile(join(work, "half"), "be");
  expect(await read(target)).toEqual({ "a.md": "good" });
  await run();
  expect(await read(target)).toEqual({ "a.md": "better" });
  expect(await readdir(join(root, "disco"))).toEqual(["copia"]);
});

test("a place that goes away in the middle says so", async () => {
  await put(source, { "a.md": "a" });
  const failure = await run({
    copy: async () => {
      await rm(join(root, "disco"), { recursive: true });
      await failWith("ENOENT");
    },
  }).catch((error: unknown) => error);
  expect((failure as PlaceFailure).reason).toBe("offline");
});

test("a file that keeps changing keeps its earlier copy and comes later", async () => {
  await put(source, { "log.md": "good", "b.md": "b" });
  await run();
  await put(source, { "log.md": "half", "b.md": "B" });
  let writes = 0;
  const result = await run({
    copy: async (from, to) => {
      await copyFile(from, to);
      if (!from.endsWith("log.md")) return;
      writes += 1;
      await writeFile(join(source, "log.md"), "x".repeat(writes));
    },
  });
  expect(result.skipped).toEqual([{ path: "log.md", reason: "busy" }]);
  expect(await read(target)).toEqual({ "b.md": "B", "log.md": "good" });
  expect((await run()).skipped).toEqual([]);
});

test("a file that is too large for the disk is skipped, and the others go on", async () => {
  await put(source, { "film.mp4": "big", "z.md": "z" });
  const result = await run({
    copy: (from, to) => (from.endsWith("film.mp4") ? failWith("EFBIG") : copyFile(from, to)),
  });
  expect(result.skipped).toEqual([{ path: "film.mp4", reason: "too-big" }]);
  expect(await read(target)).toEqual({ "z.md": "z" });
});

// Root reads every file on Linux, so there the test only runs for an ordinary user.
test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "a file and a folder that cannot be read keep their earlier copies",
  async () => {
    await put(source, { "a.md": "a", "locked.md": "good", "private/b.md": "b" });
    await run();
    await put(source, { "locked.md": "newer" });
    await chmod(join(source, "locked.md"), 0);
    await chmod(join(source, "private"), 0);
    const result = await run();
    await chmod(join(source, "private"), 0o755);
    expect(result.skipped.map((file) => file.path).sort()).toEqual(["locked.md", "private"]);
    expect(await read(target)).toEqual({ "a.md": "a", "locked.md": "good", "private/b.md": "b" });
  },
);

test.if(process.platform === "win32")(
  "a file that another program locks keeps its earlier copy",
  async () => {
    await put(source, { "book.xlsx": "good", "z.md": "z" });
    await run();
    await put(source, { "book.xlsx": "newer", "z.md": "Z" });
    // Opens the file as Excel does: nobody else may read it.
    const script = `$f=[IO.File]::Open('${join(source, "book.xlsx")}','Open','ReadWrite','None');'ready';[Console]::In.ReadLine();$f.Close()`;
    const holder = Bun.spawn(["powershell", "-NoProfile", "-Command", script], {
      stdin: "pipe",
      stdout: "pipe",
    });
    const reader = holder.stdout.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toContain("ready");
    const result = await run();
    void holder.stdin.write("\n");
    await holder.stdin.end();
    await holder.exited;
    expect(result.skipped).toEqual([{ path: "book.xlsx", reason: "busy" }]);
    expect(await read(target)).toEqual({ "book.xlsx": "good", "z.md": "Z" });
    await run();
    expect(await read(target)).toEqual({ "book.xlsx": "newer", "z.md": "Z" });
  },
);

test("replaces and removes a read-only copy", async () => {
  await put(source, { "a.md": "one", "b.md": "two" });
  await chmod(join(source, "a.md"), 0o444);
  await run();
  await chmod(join(target, "a.md"), 0o444);
  await chmod(join(target, "b.md"), 0o444);
  await chmod(join(source, "a.md"), 0o644);
  await put(source, { "a.md": "ONE!" });
  await rm(join(source, "b.md"));
  await run();
  expect(await read(target)).toEqual({ "a.md": "ONE!" });
});

test("follows a linked folder, and a link in a circle does not run for ever", async () => {
  await put(root, { "elsewhere/memory.md": "remember" });
  await put(source, { "a.md": "a" });
  const kind = process.platform === "win32" ? "junction" : "dir";
  await symlink(join(root, "elsewhere"), join(source, "memory"), kind);
  await symlink(source, join(source, "loop"), kind);
  await run();
  expect(await read(target)).toEqual({ "a.md": "a", "memory/memory.md": "remember" });
});

test("leaves out an excluded folder", async () => {
  await put(source, { "a.md": "a", "hub/secret.json": "s" });
  const scan = await scanFolder(source, [join(source, "hub")]);
  expect([...scan.files.keys()]).toEqual(["a.md"]);
});

test("a large file arrives whole, with its time", async () => {
  await writeFile(join(source, "film.bin"), Buffer.alloc(60 * 1024 * 1024, 7));
  await run();
  const [from, to] = await Promise.all([stat(join(source, "film.bin")), stat(join(target, "film.bin"))]);
  expect(to.size).toBe(from.size);
  expect((await run()).copied).toBe(0);
});

test("a disk with coarse times does not copy everything again", () => {
  const file = { size: 5, mtimeMs: 1_700_000_001_234.5, mode: 0 };
  expect(sameFile(file, { ...file, mtimeMs: 1_700_000_002_000 })).toBe(true);
  expect(sameFile(file, { ...file, mtimeMs: 1_700_000_001_000 })).toBe(true);
  expect(sameFile(file, { ...file, mtimeMs: 1_700_000_001_734 })).toBe(false);
  expect(sameFile(file, { ...file, mtimeMs: 1_700_000_009_000 })).toBe(false);
  expect(sameFile(file, { ...file, size: 6 })).toBe(false);
  expect(sameFile(file, undefined)).toBe(false);
});
