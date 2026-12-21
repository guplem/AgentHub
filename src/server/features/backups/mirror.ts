// Makes one folder equal to another. Each file is first copied whole to a working folder on the
// same disk and then renamed into place, so a crash never leaves half a file where a good one was.
// Files are removed only after everything new is in place.
import { chmod, copyFile, lstat, mkdir, open, rm, rmdir, stat, utimes } from "node:fs/promises";
import { join } from "node:path";
import type { SkippedFile } from "../../../shared/backups.ts";
import { busyCodes, renameRetrying } from "../../state/files.ts";
import { codeOf, PlaceFailure, Stopped } from "./problems.ts";
import { fullPath, scanFolder, type Scan, type ScannedFile } from "./scan.ts";

export interface MirrorOptions {
  // Where a file is written before it takes its place. Must be on the disk of the target.
  readonly work: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (done: number, total: number) => void;
  // Copies every file, also one that looks the same.
  readonly all?: boolean;
  // Copies one file. A test makes it fail.
  readonly copy?: (from: string, to: string) => Promise<void>;
}

export interface MirrorResult {
  readonly copied: number;
  readonly removed: number;
  readonly skipped: readonly SkippedFile[];
}

const fullCodes = new Set(["ENOSPC", "EDQUOT"]);
const nameCodes = new Set(["EINVAL", "ENAMETOOLONG", "EILSEQ", "ENOENT"]);

// What a failed write to a backup place means for the whole place.
export async function placeFailure(error: unknown, target: string): Promise<PlaceFailure> {
  if (error instanceof PlaceFailure) return error;
  if (fullCodes.has(codeOf(error))) return new PlaceFailure("full");
  const there = await stat(fullPath(target)).catch(() => null);
  return new PlaceFailure(there === null ? "offline" : "cannot-write");
}

// Some disks keep times in whole seconds or in steps of two, so a time without a fraction may differ
// by that much.
export function sameFile(from: ScannedFile, to: ScannedFile | undefined): boolean {
  if (to?.size !== from.size) return false;
  const apart = Math.abs(from.mtimeMs - to.mtimeMs);
  return apart < 2 || (Math.floor(to.mtimeMs) % 1000 === 0 && apart <= 2000);
}

async function readable(path: string): Promise<boolean> {
  try {
    const file = await open(path, "r");
    try {
      await file.read(Buffer.alloc(1), 0, 1, 0);
    } finally {
      await file.close();
    }
    return true;
  } catch {
    return false;
  }
}

// Asks the disk to keep the bytes before the file takes the place of a good one. Some network
// folders cannot do it, and the copy is still worth having.
async function settle(path: string): Promise<void> {
  try {
    const file = await open(path, "r+");
    try {
      await file.sync();
    } finally {
      await file.close();
    }
  } catch {
    return;
  }
}

// Removes a file or a folder, also one marked as read-only, which Windows refuses to remove.
async function removeAny(path: string): Promise<void> {
  await chmod(path, 0o777).catch(() => undefined);
  await rm(path, { recursive: true, force: true, maxRetries: 3 });
}

type Copied = "copied" | "gone" | SkippedFile["reason"];

// Copies one file to `temporary`. Copies again when the file changes meanwhile.
async function copyWhole(
  from: string,
  temporary: string,
  firstCopy: boolean,
  options: MirrorOptions,
): Promise<Copied> {
  let before = await stat(from).catch(() => null);
  for (let attempt = 1; ; attempt += 1) {
    if (before === null) return "gone";
    await (options.copy ?? copyFile)(from, temporary);
    const after = await stat(from).catch(() => null);
    const steady = after?.size === before.size && after.mtimeMs === before.mtimeMs;
    // A file that never rests keeps its earlier copy. With no earlier one, this copy is better than none.
    if (!steady && after !== null && attempt >= 3 && !firstCopy) return "busy";
    if (steady || attempt >= 3) {
      if (after === null) return "gone";
      await chmod(temporary, (after.mode & 0o777) | 0o600);
      await utimes(temporary, after.atime, after.mtime);
      await settle(temporary);
      return steady ? "copied" : "busy";
    }
    before = after;
  }
}

async function copyOne(
  source: string,
  target: string,
  path: string,
  firstCopy: boolean,
  options: MirrorOptions,
): Promise<Copied> {
  const from = fullPath(source, path);
  const to = fullPath(target, path);
  const temporary = fullPath(join(options.work, crypto.randomUUID()));
  try {
    const outcome = await copyWhole(from, temporary, firstCopy, options).catch(async (error: unknown) => {
      const code = codeOf(error);
      if (fullCodes.has(code)) throw error;
      if ((await stat(from).catch(() => null)) === null) return "gone" as const;
      if (code === "EFBIG") return "too-big" as const;
      if (!(await readable(from))) return "busy" as const;
      throw error;
    });
    if (outcome === "gone" || outcome === "too-big" || (outcome === "busy" && !firstCopy)) return outcome;
    try {
      // The parent exists already. Never made here: a disk that was just pulled out must fail.
      await chmod(to, 0o600).catch(() => undefined);
      await renameRetrying(temporary, to);
    } catch (error) {
      const code = codeOf(error);
      // The place itself answers, so only this file has a problem: its name, or a program that
      // holds the earlier copy.
      const answers = (await stat(fullPath(target)).catch(() => null)) !== null;
      if (answers && busyCodes.has(code)) return "busy";
      if (answers && nameCodes.has(code)) return "name";
      throw error;
    }
    return outcome;
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

const folded = (path: string): string => path.normalize("NFC").toLowerCase();

// On a disk that ignores capitals, "Notes.md" and "notes.md" are one file. After such a rename the
// old name is not left over: it is the file itself, which only needs its new name.
async function isSameEntry(a: string, b: string): Promise<boolean> {
  const [one, other] = await Promise.all([
    lstat(a, { bigint: true }).catch(() => null),
    lstat(b, { bigint: true }).catch(() => null),
  ]);
  return one !== null && one.ino === other?.ino && one.dev === other.dev;
}

async function removeLeftovers(
  target: string,
  want: Scan,
  have: Scan,
  skipped: readonly SkippedFile[],
): Promise<number> {
  const wantedNames = new Map<string, string>();
  for (const path of [...want.files.keys(), ...want.folders]) wantedNames.set(folded(path), path);
  const unreadHolds = (path: string): boolean =>
    want.unread.some((unread) => path === unread || path.startsWith(`${unread}/`));
  // A skipped file may be a renamed one: its old name holds the only copy until the new one arrives.
  const skippedSizes = new Set(skipped.map((file) => want.files.get(file.path)?.size));
  let removed = 0;
  // Gives an entry its new capitals. True when the entry is a wanted one, so it stays.
  const renamed = async (path: string): Promise<boolean> => {
    const wanted = wantedNames.get(folded(path));
    if (wanted === undefined) return false;
    if (!(await isSameEntry(fullPath(target, path), fullPath(target, wanted)))) return false;
    await renameRetrying(fullPath(target, path), fullPath(target, wanted)).catch(() => undefined);
    return true;
  };
  // Folders first, so the files in a folder with new capitals are found under its new name.
  const oldFolders = [...have.folders].filter((path) => !want.folders.has(path) && !unreadHolds(path)).sort();
  for (const path of oldFolders) await renamed(path);
  for (const [path, file] of have.files) {
    if (want.files.has(path) || unreadHolds(path) || skippedSizes.has(file.size)) continue;
    if (await renamed(path)) continue;
    try {
      await removeAny(fullPath(target, path));
      removed += 1;
    } catch {
      // Another program holds it. The next copy removes it.
      continue;
    }
  }
  // A folder that still holds something stays.
  for (const path of oldFolders.reverse()) {
    if (wantedNames.has(folded(path))) continue;
    await rmdir(fullPath(target, path)).catch(() => undefined);
  }
  return removed;
}

// Makes `target` equal to `source`, which was read as `want`. Junk that `target` holds stays.
// Throws a PlaceFailure when the target cannot take copies.
export async function mirror(
  source: string,
  target: string,
  want: Scan,
  options: MirrorOptions,
): Promise<MirrorResult> {
  const skipped: SkippedFile[] = want.unread.map((path) => ({ path, reason: "busy" }));
  try {
    await rm(fullPath(options.work), { recursive: true, force: true });
    await mkdir(fullPath(options.work), { recursive: true });
    await mkdir(fullPath(target), { recursive: true });
    const have = await scanFolder(target);

    // A file where a folder must go, or the other way round.
    for (const path of want.folders) {
      if (have.files.has(path)) await removeAny(fullPath(target, path));
      await mkdir(fullPath(target, path), { recursive: true }).catch((error: unknown) => {
        if (!nameCodes.has(codeOf(error))) throw error;
      });
    }
    const changed = [...want.files]
      .filter(([path, file]) => options.all === true || !sameFile(file, have.files.get(path)))
      .sort(([a], [b]) => (a < b ? -1 : 1));
    let copied = 0;
    let done = 0;
    options.onProgress?.(0, changed.length);
    for (const [path] of changed) {
      if (options.signal?.aborted === true) throw new Stopped();
      if (have.folders.has(path)) await removeAny(fullPath(target, path));
      const outcome = await copyOne(source, target, path, !have.files.has(path), options);
      if (outcome === "copied") copied += 1;
      else if (outcome !== "gone") skipped.push({ path, reason: outcome });
      done += 1;
      options.onProgress?.(done, changed.length);
    }
    const removed = await removeLeftovers(target, want, have, skipped);
    return { copied, removed, skipped };
  } catch (error) {
    if (error instanceof Stopped) throw error;
    throw await placeFailure(error, target);
  } finally {
    await rm(fullPath(options.work), { recursive: true, force: true }).catch(() => undefined);
  }
}
