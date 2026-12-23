// Makes one folder equal to another. Each file is first copied whole to a working folder on the
// same disk and then renamed into place, so a crash never leaves half a file where a good one was.
// Files are removed only after everything new is in place.
import { chmod, copyFile, lstat, mkdir, open, rm, rmdir, stat, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SkippedFile } from "../../../shared/backups.ts";
import { busyCodes, renameRetrying } from "../../state/files.ts";
import { AgentFailure, codeOf, PlaceFailure, Stopped } from "./problems.ts";
import { fullPath, scanFolder, sourceOf, withNamesOf, type Scan, type ScannedFile } from "./scan.ts";
import { isGoneFrom } from "./chats.ts";

export interface MirrorOptions {
  // Where a file is written before it takes its place. Must be on the disk of the target.
  readonly work: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (done: number, total: number) => void;
  // Copies every file, also one that looks the same.
  readonly all?: boolean;
  // Copies one file. A test makes it fail.
  readonly copy?: (from: string, to: string) => Promise<void>;
  // Runs before the first change to a file that `target` has or gets. Nothing changes when it fails.
  readonly onChange?: () => Promise<void>;
  // Removes one file that is gone from the source. A test makes it fail.
  readonly remove?: (path: string) => Promise<void>;
}

export interface MirrorResult {
  readonly copied: number;
  readonly removed: number;
  // Files that should go, but that another program held. They need one more pass.
  readonly held: number;
  readonly skipped: readonly SkippedFile[];
}

const clockStepMs = 50;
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

// "torn": a first copy of a file that never rested. "gone": the file was removed meanwhile.
type Copied = "copied" | "torn" | "gone" | SkippedFile["reason"];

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
    // The clock of a disk moves in steps, on Windows of up to 16 ms. A file that changed just now
    // could change again within one step and keep its time, so the copy waits for the next steps.
    const young = clockStepMs - (Date.now() - before.mtimeMs);
    if (young > 0) await Bun.sleep(Math.min(young, clockStepMs));
    await (options.copy ?? copyFile)(from, temporary);
    const after = await stat(from).catch(() => null);
    const steady = after?.size === before.size && after.mtimeMs === before.mtimeMs;
    // A file that never rests keeps its earlier copy. With no earlier one, this copy is better than none.
    if (!steady && after !== null && attempt >= 3 && !firstCopy) return "busy";
    if (steady || attempt >= 3) {
      if (after === null) return "gone";
      await chmod(temporary, (after.mode & 0o777) | 0o600);
      // A copy that may be torn gets a time that never matches, so the next pass copies it again.
      await utimes(temporary, after.atime, steady ? after.mtime : new Date(0));
      await settle(temporary);
      return steady ? "copied" : "torn";
    }
    before = after;
  }
}

async function takesFiles(folder: string): Promise<boolean> {
  const probe = fullPath(join(folder, crypto.randomUUID()));
  try {
    await writeFile(probe, "probe");
    await rm(probe);
    return true;
  } catch {
    return false;
  }
}

async function copyOne(
  from: string,
  target: string,
  path: string,
  firstCopy: boolean,
  options: MirrorOptions,
): Promise<Copied> {
  const to = fullPath(target, path);
  const temporary = fullPath(join(options.work, crypto.randomUUID()));
  try {
    const outcome = await copyWhole(from, temporary, firstCopy, options).catch(async (error: unknown) => {
      const code = codeOf(error);
      if (fullCodes.has(code) || error instanceof Stopped) throw error;
      if ((await stat(from).catch(() => null)) === null) return "gone" as const;
      if (code === "EFBIG") return "too-big" as const;
      if (!(await readable(from))) return "busy" as const;
      // The place takes other files, so only this one has a problem, such as a part of it that
      // another program locks.
      if (await takesFiles(options.work)) return "busy" as const;
      throw error;
    });
    if (outcome !== "copied" && outcome !== "torn") return outcome;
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
  source: string,
  target: string,
  want: Scan,
  have: Scan,
  uncopied: readonly string[],
  remove: (path: string) => Promise<void> = removeAny,
): Promise<{ readonly removed: number; readonly held: number }> {
  const wantedNames = new Map<string, string>();
  for (const path of [...want.files.keys(), ...want.folders]) wantedNames.set(folded(path), path);
  const unreadHolds = (path: string): boolean =>
    [...want.unread, ...want.away].some((unread) => path === unread || path.startsWith(`${unread}/`));
  // A file with no copy yet may be a renamed one: its old name holds the only copy until then.
  const skippedSizes = new Set(uncopied.map((path) => want.files.get(path)?.size));
  let removed = 0;
  let held = 0;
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
    // The list may be older than the disk, or have holes. Look once more before removing a copy.
    if (!(await isGoneFrom(source, want, path))) continue;
    try {
      await remove(fullPath(target, path));
      removed += 1;
    } catch {
      // Another program holds it, such as an antivirus. The caller comes back for it.
      held += 1;
    }
  }
  // A folder that still holds something stays.
  for (const path of oldFolders.reverse()) {
    if (wantedNames.has(folded(path))) continue;
    await rmdir(fullPath(target, path)).catch(() => undefined);
  }
  return { removed, held };
}

async function scanTarget(target: string): Promise<Scan> {
  try {
    return await scanFolder(target);
  } catch (error) {
    throw error instanceof AgentFailure ? new PlaceFailure("offline") : error;
  }
}

// Makes `target` equal to `source`, which was read as `want`. Junk that `target` holds stays.
// Throws a PlaceFailure when the target cannot take copies, and an AgentFailure when the source goes
// away in the middle.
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
    const have = await withNamesOf(want, await scanTarget(target), target);

    const changed = [...want.files]
      .filter(([path, file]) => options.all === true || !sameFile(file, have.files.get(path)))
      .sort(([a], [b]) => (a < b ? -1 : 1));
    if (changed.length > 0 || [...have.files.keys()].some((path) => !want.files.has(path)))
      await options.onChange?.();

    // A file where a folder must go, or the other way round.
    for (const path of want.folders) {
      if (have.files.has(path)) await removeAny(fullPath(target, path));
      await mkdir(fullPath(target, path), { recursive: true }).catch((error: unknown) => {
        if (!nameCodes.has(codeOf(error))) throw error;
      });
    }
    let copied = 0;
    let done = 0;
    let removed = 0;
    const room = { freed: false };
    options.onProgress?.(0, changed.length);
    for (const [path] of changed) {
      if (options.signal?.aborted === true) throw new Stopped();
      if (have.folders.has(path)) await removeAny(fullPath(target, path));
      const one = (): Promise<Copied> =>
        copyOne(sourceOf(source, want, path), target, path, !have.files.has(path), options);
      const outcome = await one().catch(async (error: unknown) => {
        if (!fullCodes.has(codeOf(error)) || room.freed) throw error;
        // The copies of files that the person removed may take the room that the new ones need.
        room.freed = true;
        const left = [...changed.slice(done).map(([other]) => other), ...skipped.map((file) => file.path)];
        removed += (await removeLeftovers(source, target, want, have, left, options.remove)).removed;
        if (removed === 0) throw error;
        return one();
      });
      if (outcome === "copied") copied += 1;
      else if (outcome === "gone") {
        // A source that went away as a whole throws here. It must not look like removed files.
        if (!(await isGoneFrom(source, want, path))) skipped.push({ path, reason: "busy" });
      } else skipped.push({ path, reason: outcome === "torn" ? "busy" : outcome });
      done += 1;
      options.onProgress?.(done, changed.length);
    }
    const last = await removeLeftovers(
      source,
      target,
      want,
      room.freed ? await scanTarget(target) : have,
      skipped.map((file) => file.path),
      options.remove,
    );
    return { copied, removed: removed + last.removed, held: last.held, skipped };
  } catch (error) {
    if (error instanceof Stopped || error instanceof AgentFailure) throw error;
    throw await placeFailure(error, target);
  } finally {
    await rm(fullPath(options.work), { recursive: true, force: true }).catch(() => undefined);
  }
}
