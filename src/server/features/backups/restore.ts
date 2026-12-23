// Brings an agent back from a copy, which first arrives whole in a new folder beside its place. What
// an agent held before is kept in a safety copy, and put back when the restore cannot end.
import { copyFile, mkdir, readdir, rename, rmdir } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import {
  restoreChanged,
  type FoundAgent,
  type FoundBackup,
  type RestoreBody,
  type RestoreSource,
  type RestoreStatus,
} from "../../../shared/backups.ts";
import type { Services } from "../../services.ts";
import { renameRetrying } from "../../state/files.ts";
import { agentsOf, agentsOfOthers, folderNameFor } from "../agents/index.ts";
import { agentWorks, chatArchive, holdTurns, type HeldChats } from "../chats/index.ts";
import { holdChats } from "./chats.ts";
import { backupError } from "./errors.ts";
import type { BackupManager } from "./manager.ts";
import { githubSource } from "./github/source.ts";
import { mirror } from "./mirror.ts";
import { dayOf, rootOf } from "./place.ts";
import { PlaceFailure, Stopped } from "./problems.ts";
import { afterPutBack, newRecord, Replacing, withoutAgent, type Replaced } from "./restore-record.ts";
import {
  checkParent,
  idle,
  keepLeftOut,
  exists,
  freeFolder,
  problemOf,
  removeFolder,
  RestoreFailure,
  safetyName,
  stagePrefix,
} from "./restore-files.ts";
import { fullPath, holdsNothing, scanFolder } from "./scan.ts";
import type { Turns } from "./turns.ts";
import { folderSource, type CopySource } from "./sources.ts";

interface Job {
  readonly source: CopySource;
  readonly copy: FoundAgent;
  readonly day: string | null;
  readonly signal: AbortSignal;
  readonly language: RestoreBody["language"];
}

export class Restorer {
  status: RestoreStatus = idle;
  readonly #services: Services;
  readonly #manager: BackupManager;
  // The chats of other computers never arrive while a restore shows its own.
  readonly #turns: Turns;
  readonly #replacing;
  #saying: ReturnType<typeof setTimeout> | null = null;
  #running: Promise<void> | null = null;
  // Ends once the start has put things right. A restore that the person asks for waits for it.
  #recovered: Promise<void> = Promise.resolve();
  #cancel = new AbortController();

  constructor(services: Services, manager: BackupManager, turns: Turns) {
    this.#turns = turns;
    this.#services = services;
    this.#manager = manager;
    this.#replacing = services.store("backups.replacing", Replacing, (): Replacing => null);
  }

  // Puts back what a restore left half done when the computer went off. Call it before the first
  // copies: the agent stays out of them at once, and the rest goes on in the background.
  async recover(): Promise<void> {
    const left = await this.#replacing.read();
    this.#manager.halfRestored = left?.agentId ?? null;
    this.#recovered = this.#recoverNow(left)
      .catch(() => undefined)
      .finally(() => {
        void this.#manager.refresh().catch(() => undefined);
      });
  }

  async #recoverNow(left: Replacing): Promise<void> {
    const agents = await agentsOf(this.#services).list();
    const { parent } = await agentsOf(this.#services).defaults();
    for (const folder of new Set([parent, ...agents.map((agent) => dirname(agent.folder))])) {
      for (const name of await readdir(fullPath(folder)).catch(() => [])) {
        if (name.startsWith(stagePrefix)) await removeFolder(join(folder, name));
      }
    }
    const agent = agents.find((each) => each.id === left?.agentId);
    if (left === null || agent === undefined) return;
    const half = await this.#putBack(agent, left);
    this.#set({
      ...idle,
      state: "failed",
      name: left.name,
      safetyCopy: half?.safetyCopy ?? null,
      halfDone: half !== null,
      problem: "interrupted",
    });
  }

  async find(source: RestoreSource): Promise<FoundBackup> {
    // Two people can keep their copies in one place. Each one sees their own, and what nobody has now.
    const theirs = new Set((await agentsOfOthers(this.#services)).map((agent) => agent.id));
    const found = (await (await this.#open(source))?.list()) ?? [];
    return { agents: found.filter(({ agentId }) => agentId === null || !theirs.has(agentId)) };
  }

  // Starts a restore and answers at once. The status tells how it goes.
  async start(body: RestoreBody): Promise<RestoreStatus> {
    await this.#recovered;
    if (this.#running !== null) throw backupError("busy");
    const work = Promise.withResolvers<undefined>();
    this.#running = work.promise;
    const undos: (() => void)[] = [];
    const end = (): void => {
      for (const undo of undos) undo();
      this.#running = null;
      work.resolve(undefined);
    };
    try {
      const source = await this.#open(body.source);
      const copy = (await source?.list())?.find((agent) => agent.key === body.key);
      if (source === null || copy === undefined) throw backupError("not-found");
      if (body.day === null ? copy.copiedAt === null : !copy.days.includes(body.day))
        throw backupError("not-found");
      const over = body.to.kind === "over" ? await agentsOf(this.#services).get(body.to.agentId) : null;
      if (body.to.kind === "over" && over === null) throw backupError("not-found");
      // A chat could write into the files while they are replaced: a new turn waits.
      if (over !== null) undos.push(holdTurns(this.#services, over.folder));
      if (over !== null && (await agentWorks(this.#services, over.id))) throw backupError("working");
      // An update waits until the restore ends.
      undos.push(this.#services.activity.mark("working"));
      this.#cancel = new AbortController();
      this.#set({ ...idle, state: "running", name: copy.name, canCancel: true });
      const job: Job = {
        source,
        copy,
        day: body.day,
        signal: this.#cancel.signal,
        language: body.language,
      };
      const parent = body.to.kind === "new" ? body.to.parent : "";
      void this.#turns
        .run(() =>
          this.#manager.whilePaused(() => (over === null ? this.#asNew(job, parent) : this.#over(job, over))),
        )
        .catch((error: unknown) => {
          if (error instanceof Stopped) this.#set(idle);
          else this.#set({ ...this.status, state: "failed", canCancel: false, problem: problemOf(error) });
        })
        .finally(end);
      return this.status;
    } catch (error) {
      end();
      throw error;
    }
  }

  // Forgets a restore that ended, or stops one that has not changed anything yet.
  async clear(): Promise<RestoreStatus> {
    if (this.#running === null) this.#set(idle);
    else if (this.status.canCancel) {
      this.#cancel.abort();
      await this.#running;
    }
    return this.status;
  }

  async stop(): Promise<void> {
    if (this.status.canCancel) this.#cancel.abort();
    await this.#recovered;
    await this.#running;
    if (this.#saying !== null) clearTimeout(this.#saying);
  }

  async #open(source: RestoreSource): Promise<CopySource | null> {
    if (source.kind === "github") {
      const remote = this.#manager.githubRemote;
      return remote === null ? null : githubSource(remote);
    }
    return isAbsolute(source.path) ? folderSource(resolve(source.path)) : null;
  }

  async #asNew(job: Job, parent: string): Promise<void> {
    const { source, copy, day } = job;
    const roots = this.#manager.placePaths.map(rootOf);
    await checkParent(parent, source.root === null ? roots : [...roots, source.root]);
    await mkdir(fullPath(parent), { recursive: true });
    const agents = agentsOf(this.#services);
    const { stage, skipped } = await this.#fetch(job, parent);
    const folder = await freeFolder(parent, folderNameFor(copy.name));
    const chats = await holdChats(chatArchive(this.#services), stage, { agentId: null, folder }, skipped);
    this.#set({ ...this.status, canCancel: false });
    let known: boolean;
    let added: Agent;
    try {
      known = copy.agentId !== null && (await agents.get(copy.agentId)) !== null;
      await renameRetrying(fullPath(stage), fullPath(folder));
      added = await agents.add({ folder, name: copy.name, color: copy.color });
    } catch (error) {
      await chats?.drop();
      await removeFolder(stage);
      throw error;
    }
    await chats?.show(added);
    await agents.update(added.id, { icon: copy.icon });
    // On a new computer, the agent goes on in the copy that it came from. Never with files missing:
    // the next copy would remove them there too.
    if (day === null && !known && skipped.length === 0) {
      await source.adopt(copy.key, added.id).catch(() => undefined);
    }
    this.#set({
      ...this.status,
      state: "done",
      agentId: added.id,
      skipped,
      leftOut: source.staysHere !== null,
    });
  }

  async #over(job: Job, agent: Agent): Promise<void> {
    const parent = dirname(agent.folder);
    const { stage, skipped } = await this.#fetch(job, parent);
    let chats: HeldChats | null = null;
    const lost: string[] = [];
    try {
      // A file that is missing from the copy would remove a good one.
      if (skipped.length > 0) throw new RestoreFailure("damaged");
      chats = await holdChats(
        chatArchive(this.#services),
        stage,
        { agentId: agent.id, folder: agent.folder },
        lost,
      );
      const before = (await exists(agent.folder)) ? await scanFolder(agent.folder) : null;
      this.#set({ ...this.status, canCancel: false });
      if (before === null || holdsNothing(before)) await this.#fill(stage, agent);
      else {
        if (job.source.staysHere !== null) {
          for (const [path, { size }] of before.files) {
            if (!job.source.staysHere(path, size) || (await exists(join(stage, path)))) continue;
            // The copy never held this file, so the agent keeps the one it has.
            await mkdir(fullPath(dirname(join(stage, path))), { recursive: true });
            await copyFile(fullPath(agent.folder, path), fullPath(stage, path));
          }
        }
        await this.#replace(stage, agent, job.language);
      }
      await chats?.show(agent);
    } catch (error) {
      await chats?.drop();
      throw error;
    } finally {
      await removeFolder(stage);
    }
    this.#set({ ...this.status, state: "done", agentId: agent.id, skipped: lost });
  }

  // The agent's folder is gone, or holds nothing: the copy takes its place in one step.
  async #fill(stage: string, agent: Agent): Promise<void> {
    await rmdir(fullPath(agent.folder)).catch(() => undefined);
    // What is left there is empty folders or junk. It moves aside and comes back when this fails.
    const aside = `${stage} aside`;
    const moved = await exists(agent.folder);
    if (moved) await rename(fullPath(agent.folder), fullPath(aside));
    try {
      await renameRetrying(fullPath(stage), fullPath(agent.folder));
    } catch (error) {
      if (moved) await rename(fullPath(aside), fullPath(agent.folder)).catch(() => undefined);
      throw error;
    }
    if (moved) await keepLeftOut(aside, agent.folder);
    await this.#keepRecord(withoutAgent(await this.#replacing.read(), agent.id));
  }

  // Keeps a safety copy, then replaces the files. All or nothing: a file that cannot be replaced
  // brings everything back.
  async #replace(stage: string, agent: Agent, language: Job["language"]): Promise<void> {
    const work = `${stage} work`;
    const safetyCopy = await freeFolder(
      dirname(agent.folder),
      safetyName(basename(agent.folder), dayOf(this.#services.now()), language),
    );
    const kept = await mirror(agent.folder, safetyCopy, await scanFolder(agent.folder), { work }).catch(
      async (error: unknown) => {
        await removeFolder(safetyCopy);
        throw error;
      },
    );
    if (kept.skipped.length > 0) {
      await removeFolder(safetyCopy);
      throw new RestoreFailure("cannot-write");
    }
    const last = await this.#replacing.read();
    const record = newRecord(last, { agentId: agent.id, name: this.status.name, safetyCopy });
    await this.#keepRecord(record);
    this.#set({ ...this.status, safetyCopy });
    try {
      const result = await mirror(stage, agent.folder, await scanFolder(stage), { work, all: true });
      if (result.skipped.length > 0) throw new RestoreFailure("cannot-write");
    } catch (error) {
      // The room that the arrived copy takes may be what is missing.
      await removeFolder(stage);
      const half = await this.#putBack(agent, record);
      this.#set({ ...this.status, halfDone: half !== null, safetyCopy: half?.safetyCopy ?? null });
      throw error;
    }
    await this.#keepRecord(withoutAgent(last, agent.id));
  }

  // The agent of the record stays out of the backups.
  async #keepRecord(record: Replacing): Promise<void> {
    this.#manager.halfRestored = record?.agentId ?? null;
    await this.#replacing.write(record);
  }

  // Makes the agent's folder equal to its safety copy again. When that fails too, it gives the record
  // of the mix, and the agent stays out of the backups until a restore ends well.
  async #putBack(agent: Agent, record: Replaced): Promise<Replacing> {
    let back = false;
    if (!record.givenUp) {
      try {
        const work = join(dirname(agent.folder), `${stagePrefix}back`);
        const files = await scanFolder(record.safetyCopy);
        back = (await mirror(record.safetyCopy, agent.folder, files, { work })).skipped.length === 0;
      } catch {
        // The page tells the person where the safety copy is.
      }
    }
    const { half, keep } = afterPutBack(record, back);
    await this.#keepRecord(keep);
    // Both folders hold the same now.
    if (back) await removeFolder(record.safetyCopy);
    return half;
  }

  // Brings the whole copy next to where it will live.
  async #fetch(job: Job, parent: string): Promise<{ stage: string; skipped: string[] }> {
    const { source, copy, day, signal } = job;
    const stage = join(parent, `${stagePrefix}${crypto.randomUUID().slice(0, 8)}`);
    const stopped = Promise.withResolvers<never>();
    stopped.promise.catch(() => undefined);
    const onStop = (): void => {
      stopped.reject(new Stopped());
    };
    signal.addEventListener("abort", onStop);
    if (signal.aborted) onStop();
    let fetching: Promise<string[]> = Promise.resolve([]);
    try {
      fetching = source.fetch(copy.key, day, stage, {
        work: `${stage} work`,
        signal,
        onProgress: (done, total) => {
          this.#set({ ...this.status, done, total });
        },
      });
      return { stage, skipped: await Promise.race([fetching, stopped.promise]) };
    } catch (error) {
      // The work that a stop broke off ends after its file. A network folder that hangs is not waited
      // for: what it leaves goes later.
      const quiet = fetching.then(
        () => undefined,
        () => undefined,
      );
      await Promise.race([quiet, Bun.sleep(2_000)]);
      await removeFolder(stage);
      // GitHub has its own reasons. A folder that failed is about this computer, or is gone.
      if (source.root === null && error instanceof PlaceFailure) {
        if (error.reason === "offline") throw new RestoreFailure("no-internet");
        throw new RestoreFailure(error.reason === "signed-out" ? "signed-out" : "source-gone");
      }
      if (error instanceof Stopped) {
        void quiet.then(() => removeFolder(stage));
        throw error;
      }
      const there = (await source.list().catch(() => [])).some((agent) => agent.key === copy.key);
      throw there ? error : new RestoreFailure("source-gone");
    } finally {
      signal.removeEventListener("abort", onStop);
    }
  }

  // Tells the pages. The steps of the progress come together; an end is told at once.
  #set(status: RestoreStatus): void {
    const step = status.state !== this.status.state || status.canCancel !== this.status.canCancel;
    this.status = status;
    if (step) {
      if (this.#saying !== null) clearTimeout(this.#saying);
      this.#saying = null;
      this.#services.bus.publish(restoreChanged, status);
      return;
    }
    this.#saying ??= setTimeout(() => {
      this.#saying = null;
      this.#services.bus.publish(restoreChanged, this.status);
    }, 200);
  }
}
