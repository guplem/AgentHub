import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ZipFile } from "yazl";
import { unzipTo, zipFolder } from "../../../../../src/server/features/backups/zip.ts";
import { scanFolder } from "../../../../../src/server/features/backups/scan.ts";
import { put, read, tempFolder } from "./disk.ts";

let root = "";
let remove: () => Promise<void>;
beforeEach(async () => ({ path: root, remove } = await tempFolder()));
afterEach(() => remove());

test("a folder comes back from its zip as it was", async () => {
  const from = join(root, "agent");
  await put(from, {
    "AGENTS.md": "Hola ".repeat(1000),
    "memory/año – ñ 日本.md": "é",
    "exports/foto.png": "png",
    "empty.md": "",
  });
  await mkdir(join(from, "skills"));
  await writeFile(join(from, "big.bin"), Buffer.alloc(9_000_000, 3));
  const file = join(root, "2026-12-21.zip");
  await zipFolder(from, file);
  expect((await stat(file)).size).toBeLessThan(200_000);
  const to = join(root, "back");
  await unzipTo(file, to);
  expect(await read(to)).toEqual(await read(from));
  const [before, after] = [await scanFolder(from), await scanFolder(to)];
  expect(after.folders).toEqual(before.folders);
  const apart = after.files.get("AGENTS.md")!.mtimeMs - before.files.get("AGENTS.md")!.mtimeMs;
  expect(Math.abs(apart)).toBeLessThan(2001);
});

test("a stopped zip leaves no file", async () => {
  await put(join(root, "agent"), { "a.md": "a" });
  const stop = new AbortController();
  stop.abort();
  // Many at once: a file that opens slowly must not come after its removal.
  const stopped = await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      zipFolder(join(root, "agent"), join(root, `${String(index)}.zip`), stop.signal).catch(() => "stopped"),
    ),
  );
  expect(new Set(stopped)).toEqual(new Set(["stopped"]));
  expect(await readdir(root)).toEqual(["agent"]);
});

test("a damaged zip fails instead of giving wrong files", async () => {
  await writeFile(join(root, "bad.zip"), "this is not a zip");
  expect(unzipTo(join(root, "bad.zip"), join(root, "out"))).rejects.toThrow();
});

test("a zip never writes outside its folder", async () => {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from("x"), "aa/evil.md");
  zip.end();
  const bytes = Buffer.from(await new Response(zip.outputStream as unknown as BodyInit).arrayBuffer());
  await writeFile(
    join(root, "evil.zip"),
    Buffer.from(bytes.toString("latin1").replaceAll("aa/evil.md", "../evil.md"), "latin1"),
  );
  expect(unzipTo(join(root, "evil.zip"), join(root, "out"))).rejects.toThrow();
  expect(await readdir(root)).not.toContain("evil.md");
});
