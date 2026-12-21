// Reads what a folder holds, for a copy: every file with its size and time, without the junk.
import { readdir, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep, toNamespacedPath } from "node:path";
import { isJunkFile, isJunkFolder } from "./junk.ts";

export interface ScannedFile {
  readonly size: number;
  readonly mtimeMs: number;
  readonly mode: number;
}

export interface Scan {
  // By path inside the folder, with forward slashes.
  readonly files: ReadonlyMap<string, ScannedFile>;
  readonly folders: ReadonlySet<string>;
  // Folders and files that could not be read now. What they held before must stay in the copy.
  readonly unread: readonly string[];
}

// The path of a file inside `root`. On Windows the long form, which has no limit of 260 characters.
export function fullPath(root: string, path = ""): string {
  return toNamespacedPath(path === "" ? root : join(root, ...path.split("/")));
}

// The real place of a path, with every link followed, in its ordinary form.
export async function realOf(path: string): Promise<string> {
  const real = await realpath(toNamespacedPath(path));
  if (real.startsWith("\\\\?\\UNC\\")) return `\\\\${real.slice(8)}`;
  return real.startsWith("\\\\?\\") ? real.slice(4) : real;
}

export function within(folder: string, target: string): boolean {
  const fold = (path: string): string => (process.platform === "win32" ? path.toLowerCase() : path);
  const back = relative(fold(folder), fold(target));
  return back === "" || (back !== ".." && !back.startsWith(`..${sep}`) && !isAbsolute(back));
}

// Lists `root`. Throws when `root` itself cannot be read. Links are followed, because what they
// point to is part of the agent; a link that leads back to a folder above it is left out, and so
// is every folder in `exclude`.
export async function scanFolder(root: string, exclude: readonly string[] = []): Promise<Scan> {
  const files = new Map<string, ScannedFile>();
  const folders = new Set<string>();
  const unread: string[] = [];
  const excluded = await Promise.all(exclude.map(async (path) => realOf(path).catch(() => path)));

  const visit = async (folder: string, above: readonly string[]): Promise<void> => {
    const names = await readdir(fullPath(root, folder));
    if (folder !== "" && names.includes("pyvenv.cfg")) return void folders.delete(folder);
    const inside: { path: string; above: readonly string[] }[] = [];
    await Promise.all(
      names.map(async (name) => {
        const path = folder === "" ? name : `${folder}/${name}`;
        try {
          const found = await stat(fullPath(root, path));
          if (found.isFile() && !isJunkFile(name)) {
            files.set(path, { size: found.size, mtimeMs: found.mtimeMs, mode: found.mode });
          } else if (found.isDirectory() && !isJunkFolder(name)) {
            const real = await realOf(fullPath(root, path));
            // A folder that holds one of the folders above it would never end.
            if (above.some((parent) => within(real, parent))) return;
            if (excluded.some((other) => within(other, real))) return;
            folders.add(path);
            inside.push({ path, above: [...above, real] });
          }
        } catch (error) {
          // A file that was removed since the list was read, or a link to nothing, is not there.
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") unread.push(path);
        }
      }),
    );
    for (const next of inside) {
      try {
        await visit(next.path, next.above);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") folders.delete(next.path);
        else unread.push(next.path);
      }
    }
  };
  await visit("", [await realOf(root)]);
  return { files, folders, unread };
}

// Changes when any file or folder of the scan changes.
export function fingerprint(scan: Scan): string {
  const hash = new Bun.CryptoHasher("sha256");
  for (const folder of [...scan.folders].sort()) hash.update(`${folder}\0`);
  for (const [path, file] of [...scan.files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    hash.update(`${path}\0${file.size}\0${file.mtimeMs}\0`);
  }
  for (const path of [...scan.unread].sort()) hash.update(`?${path}\0`);
  return hash.digest("hex");
}
