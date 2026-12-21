// Brings an agent back from a copy. The copy first arrives whole in a new folder beside its place, so
// a backup that goes away in the middle changes nothing. What an agent held before is kept in a
// safety copy.
import { mkdir, rm, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import {
  restoreChanged,
  type FoundAgent,
  type FoundBackup,
  type RestoreBody,
  type RestoreProblem,
  type RestoreSource,
  type RestoreStatus,
} from "../../../shared/backups.ts";
import type { Services } from "../../services.ts";
import { renameRetrying } from "../../state/files.ts";
import { agentsOf, folderNameFor } from "../agents/index.ts";
import { backupError, type BackupManager } from "./manager.ts";
import { mirror } from "./mirror.ts";
import { dayOf, rootOf } from "./place.ts";
import { AgentFailure, codeOf, PlaceFailure } from "./problems.ts";
import { fullPath, realOf, scanFolder, within } from "./scan.ts";
import { folderSource, type CopySource } from "./sources.ts";

class RestoreFailure extends Error {
  constructor(readonly reason: RestoreProblem) {
    super(reason);
  }
}

const idle: RestoreStatus = {
  state: "idle",
  name: "",
  done: 0,
  total: 0,
  agentId: null,
  safetyCopy: null,
  skipped: [],
  problem: null,
};

const exists = async (path: string): Promise<boolean> =>
  (await stat(fullPath(path)).catch(() => null)) !== null;

// `parent/name`, or `parent/name (2)` and so on when that is taken.
async function freeFolder(parent: string, name: string): Promise<string> {
  for (let count = 1; ; count += 1) {
    const folder = join(parent, count === 1 ? name : `${name} (${count})`);
    if (!(await exists(folder))) return folder;
  }
}

function problemOf(error: unknown): RestoreProblem {
  if (error instanceof RestoreFailure) return error.reason;
  if (error instanceof AgentFailure) return "source-gone";
  if (error instanceof PlaceFailure) return error.reason === "full" ? "full" : "cannot-write";
  const code = codeOf(error);
  if (code === "ENOSPC" || code === "EDQUOT") return "full";
  return ["EACCES", "EPERM", "EROFS", "ENOENT", "ENOTDIR"].includes(code) ? "cannot-write" : "damaged";
}

export class Restorer {
  status: RestoreStatus = idle;
  readonly #services: Services;
  readonly #manager: BackupManager;
  #saying: ReturnType<typeof setTimeout> | null = null;
  #running: Promise<void> | null = null;

  constructor(services: Services, manager: BackupManager) {
    this.#services = services;
    this.#manager = manager;
  }

  async find(source: RestoreSource): Promise<FoundBackup> {
    return { agents: (await (await this.#open(source))?.list()) ?? [] };
  }

  // Starts a restore and answers at once. The status tells how it goes.
  async start(body: RestoreBody): Promise<RestoreStatus> {
    if (this.#running !== null) throw backupError("busy");
    const work = Promise.withResolvers<undefined>();
    this.#running = work.promise;
    try {
      const source = await this.#open(body.source);
      const copy = (await source?.list())?.find((agent) => agent.key === body.key);
      if (source === null || copy === undefined) throw backupError("not-found");
      const known = body.day === null ? copy.copiedAt !== null : copy.days.includes(body.day);
      if (!known) throw backupError("not-found");
      const over = body.to.kind === "over" ? await agentsOf(this.#services).get(body.to.agentId) : null;
      if (body.to.kind === "over" && over === null) throw backupError("not-found");
      this.#set({ ...idle, state: "running", name: copy.name });
      const parent = body.to.kind === "new" ? body.to.parent : "";
      void this.#manager
        .whilePaused(() =>
          over === null
            ? this.#asNew(source, copy, body.day, parent)
            : this.#over(source, copy, body.day, over),
        )
        .catch((error: unknown) => {
          this.#set({ ...this.status, state: "failed", problem: problemOf(error) });
        })
        .finally(() => {
          this.#running = null;
          work.resolve(undefined);
        });
      return this.status;
    } catch (error) {
      this.#running = null;
      work.resolve(undefined);
      throw error;
    }
  }

  // Forgets a restore that ended, so the page starts clean.
  clear(): RestoreStatus {
    if (this.#running === null) this.#set(idle);
    return this.status;
  }

  async stop(): Promise<void> {
    await this.#running;
    if (this.#saying !== null) clearTimeout(this.#saying);
  }

  async #open(source: RestoreSource): Promise<CopySource | null> {
    return isAbsolute(source.path) ? folderSource(resolve(source.path)) : null;
  }

  async #asNew(source: CopySource, copy: FoundAgent, day: string | null, parent: string): Promise<void> {
    if (!isAbsolute(parent)) throw new RestoreFailure("cannot-write");
    await mkdir(fullPath(parent), { recursive: true });
    const real = await realOf(parent);
    for (const place of this.#manager.placePaths) {
      const root = await realOf(rootOf(place)).catch(() => rootOf(place));
      if (within(root, real)) throw new RestoreFailure("bad-parent");
    }
    const agents = agentsOf(this.#services);
    const { stage, skipped } = await this.#fetch(source, copy, day, parent);
    const folder = await freeFolder(parent, folderNameFor(copy.name));
    try {
      await renameRetrying(fullPath(stage), fullPath(folder));
    } catch (error) {
      await rm(fullPath(stage), { recursive: true, force: true });
      throw error;
    }
    const known = copy.agentId !== null && (await agents.get(copy.agentId)) !== null;
    const added = await agents.add({ folder, name: copy.name, color: copy.color });
    await agents.update(added.id, { icon: copy.icon });
    // On a new computer, the agent goes on in the copy that it came from.
    if (day === null && !known) await source.adopt(copy.key, added.id).catch(() => undefined);
    this.#set({ ...this.status, state: "done", agentId: added.id, skipped });
  }

  async #over(source: CopySource, copy: FoundAgent, day: string | null, agent: Agent): Promise<void> {
    const parent = dirname(agent.folder);
    const { stage, skipped: unread } = await this.#fetch(source, copy, day, parent);
    try {
      // A file that is missing from the copy would remove a good one.
      if (unread.length > 0) throw new RestoreFailure("damaged");
      const before = await scanFolder(agent.folder).catch(() => null);
      let safetyCopy: string | null = null;
      if (before !== null && before.files.size > 0) {
        safetyCopy = await freeFolder(
          parent,
          `${basename(agent.folder)} (before ${dayOf(this.#services.now())})`,
        );
        const kept = await mirror(agent.folder, safetyCopy, before, { work: `${stage} work` });
        if (kept.skipped.length > 0) {
          await rm(fullPath(safetyCopy), { recursive: true, force: true });
          throw new RestoreFailure("cannot-write");
        }
        this.#set({ ...this.status, safetyCopy });
      }
      const result = await mirror(stage, agent.folder, await scanFolder(stage), {
        work: `${stage} work`,
        all: true,
      });
      const skipped = result.skipped.map((file) => file.path);
      this.#set({ ...this.status, state: "done", agentId: agent.id, skipped });
    } finally {
      await rm(fullPath(stage), { recursive: true, force: true }).catch(() => undefined);
    }
  }

  // Brings the whole copy next to where it will live.
  async #fetch(
    source: CopySource,
    copy: FoundAgent,
    day: string | null,
    parent: string,
  ): Promise<{ stage: string; skipped: string[] }> {
    const stage = join(parent, `.agent-hub-restore-${crypto.randomUUID().slice(0, 8)}`);
    try {
      const skipped = await source.fetch(copy.key, day, stage, {
        work: `${stage} work`,
        onProgress: (done, total) => {
          this.#set({ ...this.status, done, total });
        },
      });
      return { stage, skipped };
    } catch (error) {
      await rm(fullPath(stage), { recursive: true, force: true }).catch(() => undefined);
      const there = (await source.list().catch(() => [])).some((agent) => agent.key === copy.key);
      throw there ? error : new RestoreFailure("source-gone");
    }
  }

  // Tells the pages. The steps of the progress come together; an end is told at once.
  #set(status: RestoreStatus): void {
    const ended = status.state !== this.status.state;
    this.status = status;
    if (ended && this.#saying !== null) {
      clearTimeout(this.#saying);
      this.#saying = null;
    }
    if (ended) this.#services.bus.publish(restoreChanged, status);
    else {
      this.#saying ??= setTimeout(() => {
        this.#saying = null;
        this.#services.bus.publish(restoreChanged, this.status);
      }, 200);
    }
  }
}
