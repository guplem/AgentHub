// The small steps of a restore on the disk, and what a failure of one means for the person.
import { homedir, hostname } from "node:os";
import { readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import type { RestoreBody, RestoreProblem, RestoreStatus } from "../../../shared/backups.ts";
import { inBackupFolder } from "../../../shared/protection.ts";
import { AgentFailure, codeOf, PlaceFailure } from "./problems.ts";
import { fullPath, realOf, within } from "./scan.ts";

// With a mark of this computer: another one that shares a cloud folder must not take its folders away.
const mark = Bun.hash(`${hostname()}\0${homedir()}`).toString(36);
export const stagePrefix = `.agent-hub-restore-${mark}-`;

// No restore runs, and none ended.
export const idle: RestoreStatus = {
  state: "idle",
  name: "",
  done: 0,
  total: 0,
  agentId: null,
  safetyCopy: null,
  canCancel: false,
  halfDone: false,
  leftOut: false,
  skipped: [],
  problem: null,
};

export class RestoreFailure extends Error {
  constructor(readonly reason: RestoreProblem) {
    super(reason);
  }
}

export const exists = async (path: string): Promise<boolean> =>
  (await stat(fullPath(path)).catch(() => null)) !== null;

export const removeFolder = (path: string): Promise<void> =>
  rm(fullPath(path), { recursive: true, force: true }).catch(() => undefined);

const safetyWords: Readonly<Record<RestoreBody["language"], (day: string) => string>> = {
  en: (day) => `before ${day}`,
  es: (day) => `antes del ${day}`,
  ca: (day) => `abans del ${day}`,
};

// The folder beside the agent that keeps what a restore replaces, in the person's language. Nothing
// looks for such a folder by its name, so the names of earlier versions stay good.
export const safetyName = (folder: string, day: string, language: RestoreBody["language"]): string =>
  `${folder} (${safetyWords[language](day)})`;

// `parent/name`, or `parent/name (2)` and so on when that is taken.
export async function freeFolder(parent: string, name: string): Promise<string> {
  for (let count = 1; ; count += 1) {
    const folder = join(parent, count === 1 ? name : `${name} (${count})`);
    if (!(await exists(folder))) return folder;
  }
}

// Brings back what a backup leaves out, such as `.git`, to the top of the folder.
export async function keepLeftOut(from: string, to: string): Promise<void> {
  for (const name of await readdir(fullPath(from)).catch(() => [])) {
    if (!(await exists(join(to, name)))) {
      await rename(fullPath(join(from, name)), fullPath(join(to, name))).catch(() => undefined);
    }
  }
  await removeFolder(from);
}

export function problemOf(error: unknown): RestoreProblem {
  if (error instanceof RestoreFailure) return error.reason;
  if (error instanceof AgentFailure) return "source-gone";
  if (error instanceof PlaceFailure) return error.reason === "full" ? "full" : "cannot-write";
  const code = codeOf(error);
  if (code === "ENOSPC" || code === "EDQUOT") return "full";
  return ["EACCES", "EPERM", "EROFS", "ENOENT", "ENOTDIR"].includes(code) ? "cannot-write" : "damaged";
}

// Refuses a place for a new agent that is inside a backup.
export async function checkParent(parent: string, roots: readonly string[]): Promise<void> {
  if (!isAbsolute(parent)) throw new RestoreFailure("cannot-write");
  // The nearest folder that is there tells where a new one would be.
  let there = parent;
  while (!(await exists(there)) && dirname(there) !== there) there = dirname(there);
  const real = await realOf(there);
  if (inBackupFolder(real) || inBackupFolder(parent)) throw new RestoreFailure("bad-parent");
  for (const root of roots) {
    if (within(await realOf(root).catch(() => root), real)) throw new RestoreFailure("bad-parent");
  }
}
