// The backups of one running app: which places there are, which agents wait, and what the page shows.
import { stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { z } from "zod";
import type { Agent } from "../../../shared/agents.ts";
import {
  backupsChanged,
  type BackupError,
  type BackupsChange,
  type BackupsView,
} from "../../../shared/backups.ts";
import { HttpError } from "../../http/router.ts";
import type { Services } from "../../services.ts";
import { agentsOf, samePath } from "../agents/index.ts";
import { folderDestination } from "./destination.ts";
import { demoView, type DemoScene } from "./scenes.ts";
import { openPlace, rootOf } from "./place.ts";
import { PlaceFailure } from "./problems.ts";
import { fullPath, realOf, within } from "./scan.ts";
import { backupsView, type PlaceFacts } from "./view.ts";
import { FolderWatch } from "./watch.ts";
import { PlaceWorker } from "./worker.ts";

export interface BackupTimes {
  // How long an agent's folder must be quiet before its copy starts.
  readonly settleMs: number;
  // A folder that never rests is copied at least this often.
  readonly maxWaitMs: number;
  // Every agent is compared this often, for the changes that the system did not tell.
  readonly checkMs: number;
  readonly awayRetryMs: number;
  readonly retryMs: number;
}

export const usualTimes: BackupTimes = {
  settleMs: 4_000,
  maxWaitMs: 60_000,
  checkMs: 10 * 60_000,
  awayRetryMs: 30_000,
  retryMs: 60_000,
};

const Settings = z.object({
  enabled: z.boolean(),
  historyDays: z.number().int(),
  places: z.array(z.object({ id: z.string(), path: z.string() })),
});
type Settings = z.infer<typeof Settings>;

const PlaceStatus = z.object({
  // True once the place held a copy.
  opened: z.boolean(),
  // When each agent last had a current copy, by agent id.
  copies: z.record(z.string(), z.string()),
});
type PlaceStatus = z.infer<typeof PlaceStatus>;
const Status = z.object({ places: z.record(z.string(), PlaceStatus) });
type Status = z.infer<typeof Status>;

const statusOf: Readonly<Record<BackupError, number>> = {
  "not-found": 404,
  "folder-missing": 400,
  "already-added": 409,
  "holds-agent": 409,
  "inside-agent": 409,
  "cannot-write": 409,
  busy: 409,
  working: 409,
};

export function backupError(reason: BackupError): HttpError {
  return new HttpError(statusOf[reason], reason);
}

const firstSettings = (): Settings => ({ enabled: true, historyDays: 14, places: [] });

// Puts a place in the settings before the backups start. Only the demo does this.
export async function addPlaceToStore(services: Services, path: string): Promise<void> {
  await services
    .store("backups", Settings, firstSettings)
    .write({ ...firstSettings(), places: [{ id: crypto.randomUUID(), path }] });
}

interface Place {
  readonly id: string;
  readonly path: string;
  readonly status: PlaceStatus;
  readonly worker: PlaceWorker;
  readonly forget: () => void;
}

export class BackupManager {
  readonly #services: Services;
  readonly #times: BackupTimes;
  readonly #settingsStore;
  readonly #statusStore;
  readonly #watch: FolderWatch;
  #settings: Settings = firstSettings();
  #places: Place[] = [];
  #agents: readonly Agent[] = [];
  #check: ReturnType<typeof setInterval> | null = null;
  #saying: ReturnType<typeof setTimeout> | null = null;
  #refreshing: Promise<void> = Promise.resolve();
  // The agent whose restore broke off, or runs now. It stays out of the copies.
  halfRestored: string | null = null;
  #ended = false;
  #scene: DemoScene = "real";

  constructor(services: Services, times: BackupTimes) {
    this.#services = services;
    this.#times = times;
    this.#settingsStore = services.store("backups", Settings, firstSettings);
    this.#statusStore = services.store("backups.status", Status, (): Status => ({ places: {} }));
    this.#watch = new FolderWatch({
      settleMs: times.settleMs,
      maxWaitMs: times.maxWaitMs,
      onSettled: (id) => {
        this.#mark([id]);
      },
    });
  }

  async start(): Promise<void> {
    this.#settings = await this.#settingsStore.read();
    const status = await this.#statusStore.read();
    this.#agents = await agentsOf(this.#services).list();
    this.#places = this.#settings.places.map((place) => this.#open(place, status.places[place.id]));
    this.#check = setInterval(() => void this.refresh().catch(() => undefined), this.#times.checkMs);
    // The first copies must not hold up the start of the app.
    void this.refresh().catch(() => undefined);
  }

  async stop(): Promise<void> {
    this.#ended = true;
    if (this.#check !== null) clearInterval(this.#check);
    if (this.#saying !== null) clearTimeout(this.#saying);
    await this.#refreshing;
    this.#watch.close();
    await Promise.all(this.#places.map((place) => place.worker.end()));
    await this.#saveStatus();
  }

  // Reads the agents again, watches their folders and compares every copy. One run at a time.
  refresh(): Promise<void> {
    const next = this.#refreshing.then(() => this.#refreshNow());
    this.#refreshing = next.catch(() => undefined);
    return next;
  }

  async #refreshNow(): Promise<void> {
    if (this.#ended) return;
    const before = new Map(this.#agents.map((agent) => [agent.id, JSON.stringify(agent)]));
    this.#agents = await agentsOf(this.#services).list();
    const wanted = this.#wanted();
    const kept = new Set(wanted.map((agent) => agent.id));
    for (const place of this.#places) {
      for (const id of before.keys()) if (!kept.has(id)) place.worker.forget(id);
    }
    if (this.#over()) return;
    await this.#watch.set(new Map(wanted.map((agent) => [agent.id, agent.folder])));
    this.#mark(kept);
    this.#say();
  }

  // Shows a scripted state on top of the real one. Only the demo uses it.
  show(scene: DemoScene): BackupsView {
    this.#scene = scene;
    this.#say();
    return this.view();
  }

  view(): BackupsView {
    return demoView(this.#scene, this.#realView(), this.#services.now());
  }

  #realView(): BackupsView {
    return backupsView({
      enabled: this.#settings.enabled,
      historyDays: this.#settings.historyDays,
      agents: this.#agents,
      halfRestored: this.halfRestored,
      now: this.#services.now(),
      places: this.#places.map((place): PlaceFacts => ({
        id: place.id,
        path: place.path,
        problem: place.worker.problem,
        copying: place.worker.copying,
        waiting: place.worker.waiting,
        copies: place.status.copies,
        results: place.worker.results,
      })),
    });
  }

  async change(change: BackupsChange): Promise<BackupsView> {
    this.#settings = await this.#settingsStore.update((settings) => ({
      ...settings,
      ...(change.enabled === undefined ? {} : { enabled: change.enabled }),
      ...(change.historyDays === undefined ? {} : { historyDays: change.historyDays }),
    }));
    await this.refresh();
    return this.view();
  }

  async addPlace(given: string): Promise<BackupsView> {
    const path = resolve(given);
    const found = isAbsolute(given) ? await stat(fullPath(path)).catch(() => null) : null;
    if (found?.isDirectory() !== true) throw backupError("folder-missing");
    if (this.#settings.places.some((place) => samePath(place.path, path))) throw backupError("already-added");
    const real = await realOf(path);
    for (const agent of await agentsOf(this.#services).list()) {
      const folder = await realOf(agent.folder).catch(() => resolve(agent.folder));
      if (within(folder, real)) throw backupError("inside-agent");
      if (within(real, folder)) throw backupError("holds-agent");
    }
    try {
      await openPlace(path, false);
    } catch (error) {
      if (error instanceof PlaceFailure) throw backupError("cannot-write");
      throw error;
    }
    const place = { id: crypto.randomUUID(), path };
    this.#settings = await this.#settingsStore.update((settings) => {
      if (settings.places.some((other) => samePath(other.path, path))) throw backupError("already-added");
      return { ...settings, places: [...settings.places, place] };
    });
    this.#places.push(this.#open(place, undefined));
    await this.refresh();
    return this.view();
  }

  // Takes a place off the list. Its copies stay on the disk.
  async removePlace(id: string): Promise<BackupsView> {
    const place = this.#mustFind(id);
    this.#settings = await this.#settingsStore.update((settings) => ({
      ...settings,
      places: settings.places.filter((other) => other.id !== id),
    }));
    this.#places = this.#places.filter((other) => other !== place);
    await place.worker.end();
    await this.#saveStatus();
    this.#say();
    return this.view();
  }

  // Copies everything again to a place whose earlier copies are gone.
  startAgain(id: string): BackupsView {
    const place = this.#mustFind(id);
    place.status.opened = false;
    place.forget();
    place.worker.mark(this.#ids(), true);
    return this.view();
  }

  // Runs `work` while no copy runs, then compares every agent.
  async whilePaused<T>(work: () => Promise<T>): Promise<T> {
    const held = [...this.#places];
    await Promise.all(held.map((place) => place.worker.hold()));
    try {
      return await work();
    } finally {
      for (const place of held) place.worker.release();
      void this.refresh().catch(() => undefined);
    }
  }

  // The folders of the places, for a restore that must not write into them.
  get placePaths(): readonly string[] {
    return this.#places.map((place) => place.path);
  }

  // Compares every agent now, also in a place that waits after a problem.
  copyNow(): BackupsView {
    for (const place of this.#places) {
      place.forget();
      place.worker.mark(this.#ids(), true);
    }
    return this.view();
  }

  // The stop can come while other work waits.
  #over(): boolean {
    return this.#ended;
  }

  #mustFind(id: string): Place {
    const place = this.#places.find((other) => other.id === id);
    if (place === undefined) throw backupError("not-found");
    return place;
  }

  // The agents to copy now.
  #wanted(): readonly Agent[] {
    if (!this.#settings.enabled || this.#places.length === 0) return [];
    // An agent that is half restored must not replace its good copy.
    return this.#agents.filter((agent) => agent.backup && agent.id !== this.halfRestored);
  }

  #ids(): string[] {
    return this.#wanted().map((agent) => agent.id);
  }

  #mark(ids: Iterable<string>): void {
    if (this.#ended) return;
    const list = [...ids];
    for (const place of this.#places) place.worker.mark(list);
  }

  #open(place: { id: string; path: string }, saved: PlaceStatus | undefined): Place {
    const status: PlaceStatus = saved ?? { opened: false, copies: {} };
    const destination = folderDestination({
      ...place,
      now: this.#services.now,
      historyDays: () => this.#settings.historyDays,
      hadCopies: () => status.opened,
      exclude: [this.#services.paths.state, rootOf(place.path)],
    });
    const worker = new PlaceWorker({
      destination,
      awayRetryMs: this.#times.awayRetryMs,
      retryMs: this.#times.retryMs,
      now: this.#services.now,
      find: (id) => Promise.resolve(this.#wanted().find((agent) => agent.id === id) ?? null),
      onChange: () => {
        this.#say();
      },
      onCopied: (id, at) => {
        status.opened = true;
        status.copies[id] = at;
      },
    });
    return { ...place, status, worker, forget: destination.forget };
  }

  // Tells the pages, and saves the times of the copies. Many changes at once make one message.
  #say(): void {
    if (this.#ended) return;
    this.#saying ??= setTimeout(() => {
      this.#saying = null;
      this.#services.bus.publish(backupsChanged, this.view());
      void this.#saveStatus().catch(() => undefined);
    }, 250);
  }

  async #saveStatus(): Promise<void> {
    await this.#statusStore.write({
      places: Object.fromEntries(this.#places.map((place) => [place.id, place.status])),
    });
  }
}
