// Reads the copies on GitHub for a restore.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { FoundAgent } from "../../../../shared/backups.ts";
import { insidePath } from "../../agents/index.ts";
import { dayOf, type CopyRecord } from "../place.ts";
import { PlaceFailure, Stopped } from "../problems.ts";
import { fullPath } from "../scan.ts";
import type { CopySource } from "../sources.ts";
import type { ListedCommit } from "./api.ts";
import { partMark, staysHere } from "./copy.ts";
import { blobName, recordPath, recordText, type Known, type Remote } from "./remote.ts";

const mostDays = 30;
const mostPages = 10;
const atOnce = 4;

interface SavedDay {
  readonly commit: string;
  readonly folder: string;
}

interface SavedDays {
  readonly days: ReadonlyMap<string, SavedDay>;
  readonly whole: boolean;
}

export function githubSource(remote: Remote): CopySource {
  // The commits of a folder, from `commit` back. None when that commit is gone, such as after the person
  // made the repository again.
  const commitsUntil = async (folder: string, page: number, commit?: string): Promise<ListedCommit[]> => {
    try {
      return await remote.api.commitsOf(remote.repo, folder, page, commit);
    } catch (error) {
      if (commit !== undefined && error instanceof PlaceFailure && error.reason === "changed") return [];
      throw error;
    }
  };
  // The commit at the end of each day and the folder that the agent had in it. `whole` is false while a
  // save in parts has not ended: then the files of now are not those of any day.
  const daysOf = async (folder: string, record: CopyRecord | null): Promise<SavedDays> => {
    const { since, earlier = [] } = record ?? {};
    const names = [{ folder, since, commit: undefined }, ...earlier.toReversed()];
    const days = new Map<string, SavedDay>();
    let whole: boolean | null = null;
    for (const name of names) {
      if (days.size >= mostDays) break;
      // The last change of the folder before this agent took it. It and all before are of another agent.
      const before = name.since === undefined ? [] : await commitsUntil(name.folder, 1, name.since);
      const end = before[0]?.sha;
      for (let page = 1; page <= mostPages && days.size < mostDays; page += 1) {
        const commits = await commitsUntil(name.folder, page, name.commit);
        const past = commits.findIndex(({ sha }) => sha === end);
        for (const { sha, at, message } of past === -1 ? commits : commits.slice(0, past)) {
          whole ??= !message.endsWith(partMark);
          const day = dayOf(new Date(at));
          if (!message.endsWith(partMark) && !days.has(day) && days.size < mostDays)
            days.set(day, { commit: sha, folder: name.folder });
        }
        if (commits.length < 100 || past !== -1) break;
      }
    }
    return { days, whole: whole === true };
  };
  // A long restore meets GitHub's limits and small holes in the connection. It waits and goes on with
  // the same file.
  const patiently = async <T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await work();
      } catch (error) {
        if (!(error instanceof PlaceFailure)) throw error;
        if (error.reason === "slow") await remote.sleep(error.retryAfterMs ?? 60_000);
        else if (error.reason === "offline" && attempt < 5) await remote.sleep(attempt * 2_000);
        else throw error;
        if (signal.aborted) throw new Stopped();
      }
    }
  };
  return {
    root: null,
    staysHere,
    list: async () => {
      const known = await remote.now();
      const found: FoundAgent[] = [];
      for (const { folder, record } of await remote.copies(known)) {
        const saved = await daysOf(folder, record);
        const days = [...saved.days.keys()];
        found.push({
          key: folder,
          agentId: record?.id ?? null,
          name: record?.name ?? folder,
          color: record?.color ?? "blue",
          icon: record?.icon ?? "bot",
          copiedAt: record?.copiedAt ?? null,
          days,
          // The last save of a day is its copy, so the newest day is the newest copy.
          sameAsNewest: saved.whole ? (days[0] ?? null) : null,
        });
      }
      return found.sort((a, b) => a.name.localeCompare(b.name));
    },
    fetch: async (key, day, target, options) => {
      let known: Known = await remote.now();
      let folder = key;
      if (day !== null) {
        const saved = (await daysOf(key, await remote.record(known, key))).days.get(day);
        if (saved === undefined) throw new Error("That day has no copy.");
        known = await remote.at(saved.commit);
        folder = saved.folder;
      }
      const files = [...known.files].filter(([path]) => path.startsWith(`${folder}/`));
      await mkdir(fullPath(target), { recursive: true });
      const skipped: string[] = [];
      let done = 0;
      const queue = files.values();
      const work = async (): Promise<void> => {
        for (const [at, file] of queue) {
          if (options.signal.aborted) throw new Stopped();
          const path = at.slice(folder.length + 1);
          const full = insidePath(target, path);
          // A name from Linux that Windows does not take.
          if (full === null) skipped.push(path);
          else {
            const bytes = await patiently(options.signal, () => remote.api.download(remote.repo, file.sha));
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
