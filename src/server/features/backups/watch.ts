// Hears the changes in the agents' folders. The system tells about most changes at once; a regular
// check of every agent (`manager.ts`) finds those that it did not tell, such as in a network folder.
import { watch, type FSWatcher } from "node:fs";
import { stat } from "node:fs/promises";
import { isJunkPath } from "./junk.ts";

export interface FolderWatchOptions {
  // Called once an agent's folder is quiet for `settleMs`, and at least every `maxWaitMs`.
  readonly onSettled: (id: string) => void;
  readonly settleMs: number;
  readonly maxWaitMs: number;
}

interface Watched {
  readonly folder: string;
  readonly watcher: FSWatcher | null;
  // The identity of the folder on the disk. A folder that was removed and made again has another.
  readonly entry: string | null;
}

export class FolderWatch {
  readonly #options: FolderWatchOptions;
  readonly #watched = new Map<string, Watched>();
  readonly #timers = new Map<string, { timer: ReturnType<typeof setTimeout>; since: number }>();

  constructor(options: FolderWatchOptions) {
    this.#options = options;
  }

  // Watches exactly these folders, by agent id.
  async set(folders: ReadonlyMap<string, string>): Promise<void> {
    for (const id of [...this.#watched.keys()]) if (!folders.has(id)) this.#drop(id);
    for (const [id, folder] of folders) {
      const found = await stat(folder, { bigint: true }).catch(() => null);
      const entry = found === null ? null : `${String(found.dev)}:${String(found.ino)}`;
      const current = this.#watched.get(id);
      if (current?.folder === folder && current.entry === entry && current.watcher !== null) continue;
      this.#drop(id);
      this.#watched.set(id, { folder, entry, watcher: entry === null ? null : this.#open(id, folder) });
    }
  }

  // Counts as a change of the folder.
  touch(id: string): void {
    const now = Date.now();
    const pending = this.#timers.get(id);
    const since = pending?.since ?? now;
    if (pending !== undefined) clearTimeout(pending.timer);
    const wait = Math.max(0, Math.min(this.#options.settleMs, since + this.#options.maxWaitMs - now));
    const timer = setTimeout(() => {
      this.#timers.delete(id);
      this.#options.onSettled(id);
    }, wait);
    this.#timers.set(id, { timer, since });
  }

  close(): void {
    for (const id of [...this.#watched.keys()]) this.#drop(id);
    for (const { timer } of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
  }

  #open(id: string, folder: string): FSWatcher | null {
    try {
      const watcher = watch(folder, { recursive: true }, (_event, name: unknown) => {
        // The system gives no name for some changes, such as when the folder itself goes.
        if (typeof name !== "string" || !isJunkPath(name)) this.touch(id);
      });
      watcher.on("error", () => {
        this.#drop(id);
      });
      return watcher;
    } catch {
      return null;
    }
  }

  #drop(id: string): void {
    const watched = this.#watched.get(id);
    this.#watched.delete(id);
    try {
      watched?.watcher?.close();
    } catch {
      return;
    }
  }
}
