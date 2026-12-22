// Whether a folder can become a backup place.
import { stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import { backupFolderName } from "../../../shared/protection.ts";
import { backupError } from "./errors.ts";
import { realOrGiven } from "./guard.ts";
import { openPlace, rootOf } from "./place.ts";
import { PlaceFailure } from "./problems.ts";
import { fullPath, realOf, within } from "./scan.ts";

// The person may pick the backup folder itself. The place is the folder around it.
export function aroundBackup(picked: string): string {
  return basename(picked).toLowerCase() === backupFolderName.toLowerCase() ? dirname(picked) : picked;
}

// Gives the path of the place, ready for copies. Agents may live in it, but not in its backup.
export async function openNewPlace(
  given: string,
  agents: readonly Agent[],
  isThere: (path: string) => boolean,
): Promise<string> {
  const path = aroundBackup(resolve(given));
  const found = isAbsolute(given) ? await stat(fullPath(path)).catch(() => null) : null;
  if (found?.isDirectory() !== true) throw backupError("folder-missing");
  if (isThere(path)) throw backupError("already-added");
  const real = await realOf(path);
  for (const agent of agents) {
    const folder = await realOrGiven(agent.folder);
    if (within(folder, real)) throw backupError("inside-agent");
    if (within(rootOf(real), folder)) throw backupError("holds-agent");
  }
  try {
    await openPlace(path, false);
  } catch (error) {
    if (error instanceof PlaceFailure) throw backupError("cannot-write");
    throw error;
  }
  return path;
}
