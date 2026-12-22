// Reads what a folder holds, for a copy: every file with its size and time, without the junk.
import { lstat, readdir, realpath, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep, toNamespacedPath } from "node:path";
import { nameKey } from "../../platform/same-name.ts";
import { isEnvironmentPart, isJunkFile, isJunkFolder } from "./junk.ts";
import { AgentFailure, codeOf } from "./problems.ts";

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
  // Links to something that is not there now, such as a folder on a disk that is not connected.
  // What they held before stays in the copy too.
  readonly away: readonly string[];
  // Files that a copy takes from another place on this computer: their real paths, by path in the copy.
  readonly elsewhere?: ReadonlyMap<string, string>;
  // Of those, the ones that may leave the copy.
  readonly dropped?: ReadonlySet<string>;
}

// Where the file of a scan of `root` really is.
export const sourceOf = (root: string, scan: Scan, path: string): string =>
  scan.elsewhere?.get(path) ?? fullPath(root, path);

// The path of a file inside `root`. On Windows the long form, which has no limit of 260 characters.
export function fullPath(root: string, path = ""): string {
  return toNamespacedPath(path === "" ? root : join(root, ...path.split("/")));
}

const noRealPath = new Set(["EISDIR", "EINVAL", "ENOSYS", "UNKNOWN"]);

// The real place of a path, with every link followed, in its ordinary form.
export async function realOf(path: string): Promise<string> {
  const real = await realpath(toNamespacedPath(path)).catch(async (error: unknown) => {
    // Some drives that a program makes cannot name the real place of a folder that is there.
    if (!noRealPath.has(codeOf(error))) throw error;
    await stat(toNamespacedPath(path));
    return resolve(path);
  });
  if (real.startsWith("\\\\?\\UNC\\")) return `\\\\${real.slice(8)}`;
  return real.startsWith("\\\\?\\") ? real.slice(4) : real;
}

export function within(folder: string, target: string): boolean {
  const back = relative(nameKey(folder), nameKey(target));
  return back === "" || (back !== ".." && !back.startsWith(`..${sep}`) && !isAbsolute(back));
}

// Which folder on the disk this is. Null when it is not there.
async function entryOf(path: string): Promise<string | null> {
  const found = await stat(fullPath(path), { bigint: true }).catch(() => null);
  return found === null ? null : `${String(found.dev)}:${String(found.ino)}`;
}

// Before macOS 14, iCloud puts ".name.icloud" in the place of a file that is only online now.
const cloudOnly = /^\.(.+)\.icloud$/;
export const isInCloudOnly = (path: string): Promise<boolean> =>
  lstat(join(dirname(path), `.${basename(path)}.icloud`)).then(
    () => true,
    () => false,
  );

// True only when `path` was removed from `root`. False when it is there, or when a disk that holds a
// part of the way to it is away.
export async function isGone(root: string, path: string): Promise<boolean> {
  if ((await entryOf(root)) === null) throw new AgentFailure("missing");
  const parts = path.split("/");
  for (let count = 1; count <= parts.length; count += 1) {
    const step = fullPath(root, parts.slice(0, count).join("/"));
    try {
      if ((await lstat(step)).isSymbolicLink()) await stat(step);
    } catch (error) {
      const link = await lstat(step).catch(() => null);
      if (link === null && (await isInCloudOnly(step))) return false;
      return link === null && ["ENOENT", "ENOTDIR"].includes(codeOf(error)) && (await entryOf(root)) !== null;
    }
  }
  return false;
}

// Lists `root`. Throws when `root` itself cannot be read. Links are followed, because what they
// point to is part of the agent; a link that leads back to a folder above it is left out, and so
// is every folder in `exclude`.
export async function scanFolder(root: string, exclude: readonly string[] = []): Promise<Scan> {
  const files = new Map<string, ScannedFile>();
  const folders = new Set<string>();
  const unread: string[] = [];
  const away: string[] = [];
  const excluded = await Promise.all(exclude.map(async (path) => realOf(path).catch(() => path)));

  const visit = async (folder: string, above: readonly string[]): Promise<void> => {
    const names = await readdir(fullPath(root, folder));
    const inside: { path: string; above: readonly string[] }[] = [];
    await Promise.all(
      names.map(async (name) => {
        if (isEnvironmentPart(name, names)) return;
        const path = folder === "" ? name : `${folder}/${name}`;
        const online = process.platform === "darwin" ? cloudOnly.exec(name)?.[1] : undefined;
        if (online !== undefined) {
          unread.push(folder === "" ? online : `${folder}/${online}`);
          return;
        }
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
          if (codeOf(error) !== "ENOENT") unread.push(path);
          // A link that is still there points to something away. Else the file was just removed.
          else if ((await lstat(fullPath(root, path)).catch(() => null)) !== null) away.push(path);
        }
      }),
    );
    for (const next of inside) {
      try {
        await visit(next.path, next.above);
      } catch (error) {
        if (codeOf(error) === "ENOENT") folders.delete(next.path);
        else unread.push(next.path);
      }
    }
  };
  const before = await entryOf(root);
  await visit("", [await realOf(root)]);
  // A disk that was pulled out in the middle gives a list with holes.
  if (before === null || (await entryOf(root)) !== before) throw new AgentFailure("missing");
  return { files, folders, unread, away };
}

// True for a folder with nothing in it. What cannot be read now still counts as
// something, and a link to something that is not there does not.
export const holdsNothing = ({ files, unread }: Scan): boolean => files.size === 0 && unread.length === 0;

// Changes when any file or folder of the scan changes.
export function fingerprint(scan: Scan): string {
  const hash = new Bun.CryptoHasher("sha256");
  for (const folder of [...scan.folders].sort()) hash.update(`${folder}\0`);
  for (const [path, file] of [...scan.files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    hash.update(`${path}\0${file.size}\0${file.mtimeMs}\0`);
  }
  for (const path of [...scan.unread, ...scan.away].sort()) hash.update(`?${path}\0`);
  return hash.digest("hex");
}

// A Mac disk of the older kind writes an accent as a letter with a mark, whatever the program gave. One
// file then has two names: this gives the scan of `root` the names of `want`.
export async function withNamesOf(want: Scan, found: Scan, root: string): Promise<Scan> {
  const wanted = new Map<string, string>();
  for (const path of [...want.files.keys(), ...want.folders])
    if (!found.files.has(path) && !found.folders.has(path)) wanted.set(path.normalize("NFC"), path);
  if (wanted.size === 0) return found;
  const nameOf = async (path: string): Promise<string> => {
    if (want.files.has(path) || want.folders.has(path)) return path;
    const other = wanted.get(path.normalize("NFC"));
    if (other === undefined) return path;
    const [one, two] = await Promise.all([entryOf(join(root, path)), entryOf(join(root, other))]);
    return one !== null && one === two ? other : path;
  };
  const files = new Map<string, ScannedFile>();
  for (const [path, file] of found.files) files.set(await nameOf(path), file);
  const folders = new Set<string>();
  for (const path of found.folders) folders.add(await nameOf(path));
  return { ...found, files, folders };
}
