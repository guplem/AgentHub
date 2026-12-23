// Where a restore reads copies from. A folder now, and GitHub.
import { basename, join } from "node:path";
import { stat } from "node:fs/promises";
import type { FoundAgent } from "../../../shared/backups.ts";
import { backupFolderName } from "../../../shared/protection.ts";
import { mirror } from "./mirror.ts";
import {
  adoptCopy,
  findCopies,
  historyDays,
  historyFile,
  liveFolder,
  recordsFolder,
  rootOf,
} from "./place.ts";
import { fullPath, scanFolder, withNamesOf } from "./scan.ts";
import { unzipTo } from "./zip.ts";

export interface FetchOptions {
  readonly work: string;
  readonly signal: AbortSignal;
  readonly onProgress: (done: number, total: number) => void;
}

export interface CopySource {
  // The backup folder, which must never get an agent inside it. Null for one that is not a folder.
  readonly root: string | null;
  // True for a file that this backup never holds. Null when it holds every file.
  readonly staysHere: ((path: string, size: number) => boolean) | null;
  readonly list: () => Promise<FoundAgent[]>;
  // Writes one copy into the empty folder `target`. Gives the files that could not be read.
  readonly fetch: (
    key: string,
    day: string | null,
    target: string,
    options: FetchOptions,
  ) => Promise<string[]>;
  // The live copy goes on as the copy of this agent.
  readonly adopt: (key: string, agentId: string) => Promise<void>;
}

async function isFolder(path: string): Promise<boolean> {
  return (await stat(fullPath(path)).catch(() => null))?.isDirectory() === true;
}

// The person may pick the folder that holds "Agent Hub Backup", or that folder itself.
async function findRoot(path: string): Promise<string | null> {
  if (await isFolder(rootOf(path))) return rootOf(path);
  if ((await isFolder(path)) && (await isFolder(join(path, recordsFolder)))) return path;
  if (basename(path) === backupFolderName && (await isFolder(path))) return path;
  return null;
}

export async function folderSource(path: string): Promise<CopySource | null> {
  const root = await findRoot(path);
  if (root === null) return null;
  return {
    root,
    staysHere: null,
    list: async () => {
      const found = await Promise.all(
        (await findCopies(root)).map(async ({ folder, record }): Promise<FoundAgent> => {
          const changed = await stat(fullPath(liveFolder(root, folder))).catch(() => null);
          const days = await historyDays(root, folder);
          const copiedAt = record?.copiedAt ?? null;
          // The daily copy is the first one of its day. Later changes that day are only in the live copy.
          const still =
            record?.changing !== true && copiedAt !== null && copiedAt <= (record?.historyAt ?? "");
          return {
            key: folder,
            agentId: record?.id ?? null,
            name: record?.name ?? folder,
            color: record?.color ?? "blue",
            icon: record?.icon ?? "bot",
            copiedAt: record === null ? (changed?.mtime.toISOString() ?? null) : record.copiedAt,
            days,
            sameAsNewest: still ? (days[0] ?? null) : null,
          };
        }),
      );
      return found
        .filter((agent) => agent.copiedAt !== null || agent.days.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    fetch: async (key, day, target, options) => {
      if (day !== null) {
        await unzipTo(historyFile(root, key, day), target, options.onProgress, options.signal);
        return [];
      }
      const live = liveFolder(root, key);
      const want = await scanFolder(live);
      const result = await mirror(live, target, want, options);
      const skipped = new Set(result.skipped.map((file) => file.path));
      // Nothing may be missing in silence.
      const have = await withNamesOf(want, await scanFolder(target), target);
      for (const path of want.files.keys()) if (!have.files.has(path)) skipped.add(path);
      return [...skipped];
    },
    adopt: (key, agentId) => adoptCopy(root, key, agentId),
  };
}
