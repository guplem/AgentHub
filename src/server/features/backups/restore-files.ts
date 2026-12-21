// The small steps of a restore on the disk, and what a failure of one means for the person.
import { rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { RestoreProblem } from "../../../shared/backups.ts";
import { AgentFailure, codeOf, PlaceFailure } from "./problems.ts";
import { fullPath } from "./scan.ts";

export class RestoreFailure extends Error {
  constructor(readonly reason: RestoreProblem) {
    super(reason);
  }
}

export const exists = async (path: string): Promise<boolean> =>
  (await stat(fullPath(path)).catch(() => null)) !== null;

export const removeFolder = (path: string): Promise<void> =>
  rm(fullPath(path), { recursive: true, force: true }).catch(() => undefined);

// `parent/name`, or `parent/name (2)` and so on when that is taken.
export async function freeFolder(parent: string, name: string): Promise<string> {
  for (let count = 1; ; count += 1) {
    const folder = join(parent, count === 1 ? name : `${name} (${count})`);
    if (!(await exists(folder))) return folder;
  }
}

export function problemOf(error: unknown): RestoreProblem {
  if (error instanceof RestoreFailure) return error.reason;
  if (error instanceof AgentFailure) return "source-gone";
  if (error instanceof PlaceFailure) return error.reason === "full" ? "full" : "cannot-write";
  const code = codeOf(error);
  if (code === "ENOSPC" || code === "EDQUOT") return "full";
  return ["EACCES", "EPERM", "EROFS", "ENOENT", "ENOTDIR"].includes(code) ? "cannot-write" : "damaged";
}
