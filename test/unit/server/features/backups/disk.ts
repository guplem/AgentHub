// Helpers for tests that work on real temporary folders.
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fullPath, scanFolder } from "../../../../../src/server/features/backups/scan.ts";

export async function tempFolder(): Promise<{ path: string; remove: () => Promise<void> }> {
  const path = await mkdtemp(join(tmpdir(), "agenthub-backups-"));
  return { path, remove: () => rm(fullPath(path), { recursive: true, force: true, maxRetries: 5 }) };
}

// Each file gets its own time, so a rewrite with the same size still looks changed.
let clock = Date.UTC(2026, 0, 5, 10, 0, 0, 123);

export async function put(root: string, files: Record<string, string>): Promise<void> {
  for (const [path, text] of Object.entries(files)) {
    const file = fullPath(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
    clock += 10_007;
    await utimes(file, new Date(clock), new Date(clock));
  }
}

// Every file of a folder with its text. A copy may run meanwhile, so a file that goes away between
// the list and the read is not there.
export async function read(root: string): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const path of [...(await scanFolder(root)).files.keys()].sort()) {
    const text = await readFile(fullPath(root, path), "utf8").catch(() => null);
    if (text !== null) found[path] = text;
  }
  return found;
}
