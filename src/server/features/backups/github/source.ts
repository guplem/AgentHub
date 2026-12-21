// Reads the copies on GitHub for a restore.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { FoundAgent } from "../../../../shared/backups.ts";
import { insidePath } from "../../agents/index.ts";
import { dayOf } from "../place.ts";
import { Stopped } from "../problems.ts";
import { fullPath } from "../scan.ts";
import type { CopySource } from "../sources.ts";
import { blobName, recordPath, recordText, type Known, type Remote } from "./remote.ts";

const mostDays = 30;
const atOnce = 4;

export function githubSource(remote: Remote): CopySource {
  // The commit at the end of each day, by agent folder.
  const daysOf = async (folder: string): Promise<Map<string, string>> => {
    const days = new Map<string, string>();
    for (const { sha, at } of await remote.api.commitsOf(remote.repo, folder)) {
      const day = dayOf(new Date(at));
      if (!days.has(day) && days.size < mostDays) days.set(day, sha);
    }
    return days;
  };
  return {
    root: null,
    list: async () => {
      const known = await remote.now();
      const found: FoundAgent[] = [];
      for (const { folder, record } of await remote.copies(known)) {
        const days = await daysOf(folder);
        found.push({
          key: folder,
          agentId: record?.id ?? null,
          name: record?.name ?? folder,
          color: record?.color ?? "blue",
          icon: record?.icon ?? "bot",
          copiedAt: record?.copiedAt ?? null,
          days: [...days.keys()],
        });
      }
      return found.sort((a, b) => a.name.localeCompare(b.name));
    },
    fetch: async (key, day, target, options) => {
      let known: Known = await remote.now();
      if (day !== null) {
        const commit = (await daysOf(key)).get(day);
        if (commit === undefined) throw new Error("That day has no copy.");
        known = await remote.at(commit);
      }
      const files = [...known.files].filter(([path]) => path.startsWith(`${key}/`));
      await mkdir(fullPath(target), { recursive: true });
      const skipped: string[] = [];
      let done = 0;
      const queue = files.values();
      const work = async (): Promise<void> => {
        for (const [at, file] of queue) {
          if (options.signal.aborted) throw new Stopped();
          const path = at.slice(key.length + 1);
          const full = insidePath(target, path);
          // A name from Linux that Windows does not take.
          if (full === null) skipped.push(path);
          else {
            const bytes = await remote.api.download(remote.repo, file.sha);
            if (blobName(bytes) !== file.sha) throw new Error("GitHub sent other bytes than it keeps.");
            await mkdir(fullPath(dirname(full)), { recursive: true });
            await writeFile(fullPath(full), bytes, { mode: file.mode === "100755" ? 0o755 : 0o644 });
          }
          done += 1;
          options.onProgress(done, files.length);
        }
      };
      await Promise.all(Array.from({ length: atOnce }, work));
      return skipped;
    },
    adopt: async (key, agentId) => {
      const known = await remote.now();
      const record = await remote.record(known, key);
      if (record === null) return;
      const content = recordText({ ...record, id: agentId });
      await remote.save(known, [{ path: recordPath(key), mode: "100644", content }], record.name);
    },
  };
}
