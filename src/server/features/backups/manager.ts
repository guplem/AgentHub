// The backups of one running app: which places there are, which agents wait, and what the page shows.
import { mkdir } from "node:fs/promises";
import type { Agent } from "../../../shared/agents.ts";
import { backupsChanged, type BackupsChange, type BackupsView } from "../../../shared/backups.ts";
import type { FolderAbout } from "../../../shared/protection.ts";
import type { Services } from "../../services.ts";
import { agentsOf } from "../agents/index.ts";
import { backupError } from "./errors.ts";
import type { RepositoryName } from "./github/api.ts";
import { createGitHub } from "./github/index.ts";
import type { Remote } from "./github/remote.ts";
import type { GitHubService } from "./github/service.ts";
import { Guard, realOrGiven, type Surroundings } from "./guard.ts";
import { within } from "./scan.ts";
import {
  computerPlace,
  computerStored,
  firstSettings,
  holdsFolder,
  openDestination,
  sameRepository,
  settingsStore,
  shownPlace,
  Status,
  type PlaceStatus,
  type Settings,
  type StoredPlace,
} from "./settings.ts";
import { openNewPlace } from "./new-place.ts";
import { demoView, type DemoScene } from "./scenes.ts";
import { backupsView, type PlaceFacts } from "./view.ts";
import type { BackupTimes } from "./times.ts";
import { FolderWatch } from "./watch.ts";
import { PlaceWorker } from "./worker.ts";

interface Place {
  readonly stored: StoredPlace;
  readonly status: PlaceStatus;
  readonly worker: PlaceWorker;
  readonly forget: () => void;
}

export class BackupManager {
  // The login to GitHub and its repository.
  readonly github: GitHubService;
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
  // Which place takes what of each agent.
  readonly #guard: Guard;
  // Ends once the first look at the computer is over: until then nobody knows what protects an agent.
  readonly #looked = Promise.withResolvers<undefined>();
  readonly #stopping = Promise.withResolvers<undefined>();
  // The agent whose restore broke off, or runs now. It stays out of the copies.
  halfRestored: string | null = null;
  #ended = false;
  #scene: DemoScene = "real";

  constructor(services: Services, times: BackupTimes, around: Surroundings) {
    this.#services = services;
    this.#guard = new Guard(around, computerPlace, services.paths.home);
    this.github = createGitHub(services, (repo) => this.#connected(repo));
    this.#times = times;
    this.#settingsStore = settingsStore(services);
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
    this.#places = [computerStored(this.#services), ...this.#settings.places].map((place) =>
      this.#open(place, status.places[place.id]),
    );
    this.#check = setInterval(() => void this.refresh().catch(() => undefined), this.#times.checkMs);
    // The first copies must not hold up the start of the app.
    void this.refresh()
      .catch(() => undefined)
      .finally(() => {
        this.#looked.resolve(undefined);
      });
  }

  // What the page shows, once the computer told where the agents are.
  async known(): Promise<BackupsView> {
    await this.#looked.promise;
    return this.view();
  }

  // Knows the computer around, once `known` has answered.
  get guard(): Guard {
    return this.#guard;
  }

  // The person says whether a program keeps a folder online.
  async say(path: string, online: boolean): Promise<void> {
    const real = await realOrGiven(path);
    const around = (folder: string): boolean => within(folder, real);
    this.#settings = await this.#settingsStore.update((settings) => ({
      ...settings,
      online: online
        ? [...settings.online.filter((folder) => folder !== real), real]
        : settings.online.filter((folder) => !around(folder)),
    }));
    await this.refresh();
  }

  // What a folder would mean for an agent in it.
  async about(folder: string): Promise<FolderAbout> {
    await this.#looked.promise;
    return this.#guard.about(folder, this.#settings.enabled);
  }

  async stop(): Promise<void> {
    this.#ended = true;
    this.#stopping.resolve(undefined);
    await this.github.cancel();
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
    const agents = await agentsOf(this.#services).list();
    const { enabled, online: said } = this.#settings;
    const { parent: home } = await agentsOf(this.#services).defaults();
    const places = this.#places.map((place) => place.stored);
    // The computer can take long to tell about its disks. The end of the app does not wait for it.
    const look = this.#guard.look({ agents, places, enabled, said, home });
    await Promise.race([look, this.#stopping.promise]);
    if (this.#over()) return;
    this.#agents = agents;
    const wanted = this.#wanted();
    if (wanted.some((agent) => this.#guard.role(computerPlace, agent.id) !== "none"))
      await mkdir(computerStored(this.#services).path, { recursive: true }).catch(() => undefined);
    const kept = new Set(wanted.map((agent) => agent.id));
    for (const place of this.#places) {
      for (const id of before.keys())
        if (!kept.has(id) || !this.#takes(place.stored.id, id)) place.worker.forget(id);
    }
    if (this.#over()) return;
    await this.#watch.set(new Map(wanted.map((agent) => [agent.id, agent.folder])));
    this.#mark(kept);
    this.#say();
  }

  // A chat changed. Null: one was removed, and it does not say of which agent.
  chatChanged(agentId: string | null): void {
    for (const id of this.#ids()) if (agentId === null || agentId === id) this.#watch.touch(id);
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
      protection: (id) => this.#guard.protection(id),
      home: this.#guard.home,
      places: this.#places.map((place): PlaceFacts => ({
        ...shownPlace(place.stored),
        problem: place.worker.problem,
        copying: place.worker.copying,
        waiting: place.worker.waiting,
        copies: place.status.copies,
        online: this.#guard.online(place.stored.id),
        role: (id) => this.#guard.role(place.stored.id, id),
        elsewhere: (id) => this.#guard.isElsewhere(place.stored.id, id),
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

  async addPlace(given: string, online?: boolean): Promise<BackupsView> {
    const path = await openNewPlace(
      given,
      this.#services.paths.state,
      await agentsOf(this.#services).list(),
      (other) => holdsFolder(this.#settings, other),
    );
    if (online !== undefined) await this.say(path, online);
    // What the person does now counts more than a scripted state of the demo.
    this.#scene = "real";
    await this.#add({ kind: "folder", id: crypto.randomUUID(), path }, (settings) => {
      if (holdsFolder(settings, path)) throw backupError("already-added");
      return settings.places;
    });
    return this.view();
  }

  // The person signed in to GitHub, and `repo` is their repository. One repository at a time.
  async #connected(repo: RepositoryName): Promise<void> {
    const same = this.#places.find((place) => sameRepository(place.stored, repo));
    if (same !== undefined) {
      this.startAgain(same.stored.id);
      return;
    }
    const old = this.#places.filter((place) => place.stored.kind === "github");
    this.#places = this.#places.filter((place) => !old.includes(place));
    await Promise.all(old.map((place) => place.worker.end()));
    await this.#add({ kind: "github", id: crypto.randomUUID(), ...repo }, (settings) =>
      settings.places.filter((place) => place.kind !== "github"),
    );
  }

  // Where a restore reads from GitHub. Null while it is not connected.
  get githubRemote(): Remote | null {
    const stored = this.#places.find((place) => place.stored.kind === "github")?.stored;
    return stored?.kind === "github" ? this.github.remote(stored) : null;
  }

  async #add(place: StoredPlace, others: (settings: Settings) => readonly StoredPlace[]): Promise<void> {
    this.#settings = await this.#settingsStore.update((settings) => ({
      ...settings,
      places: [...others(settings), place],
    }));
    this.#places.push(this.#open(place, undefined));
    await this.refresh();
  }

  // Takes a place off the list. Its copies stay on the disk.
  async removePlace(id: string): Promise<BackupsView> {
    // The daily copies on this computer are no choice of the person, so no page offers to remove them.
    if (id === computerPlace) throw backupError("not-found");
    const place = this.#mustFind(id);
    this.#settings = await this.#settingsStore.update((settings) => ({
      ...settings,
      places: settings.places.filter((other) => other.id !== id),
    }));
    this.#places = this.#places.filter((other) => other !== place);
    await place.worker.end();
    // The repository stays on GitHub. Only the login goes.
    if (place.stored.kind === "github") await this.github.signOut();
    await this.#saveStatus();
    // What protects each agent is another thing now.
    await this.refresh();
    return this.view();
  }

  // Copies everything again to a place whose earlier copies are gone.
  startAgain(id: string): BackupsView {
    const place = this.#mustFind(id);
    place.status.opened = false;
    place.forget();
    place.worker.clearProblem();
    place.worker.mark(this.#ids(place), true);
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
    return [computerStored(this.#services), ...this.#settings.places].flatMap((place) =>
      place.kind === "folder" ? [place.path] : [],
    );
  }

  // Compares every agent now, also in a place that waits after a problem.
  copyNow(): BackupsView {
    for (const place of this.#places) {
      place.forget();
      place.worker.mark(this.#ids(place), true);
    }
    return this.view();
  }

  // The stop can come while other work waits.
  #over(): boolean {
    return this.#ended;
  }

  #mustFind(id: string): Place {
    const place = this.#places.find((other) => other.stored.id === id);
    if (place === undefined) throw backupError("not-found");
    return place;
  }

  // The agents to copy now.
  #wanted(): readonly Agent[] {
    if (!this.#settings.enabled) return [];
    // An agent that is half restored must not replace its good copy.
    return this.#agents.filter((agent) => agent.backup && agent.id !== this.halfRestored);
  }

  // Those that go to one place, or to any.
  #ids(place?: Place): string[] {
    const ids = this.#wanted().map((agent) => agent.id);
    return place === undefined ? ids : ids.filter((id) => this.#takes(place.stored.id, id));
  }

  #takes(placeId: string, agentId: string): boolean {
    return this.#guard.role(placeId, agentId) !== "none";
  }

  #mark(ids: Iterable<string>): void {
    if (this.#ended) return;
    const list = [...ids];
    for (const place of this.#places)
      place.worker.mark(list.filter((id) => this.#takes(place.stored.id, id)));
  }

  #open(stored: StoredPlace, saved: PlaceStatus | undefined): Place {
    const status: PlaceStatus = saved ?? { opened: false, copies: {} };
    const destination = openDestination(stored, {
      services: this.#services,
      github: this.github,
      historyDays: () => this.#settings.historyDays,
      hadCopies: () => status.opened,
      chatsOnly: (id) => this.#guard.role(stored.id, id) === "chats",
      backups: () => this.placePaths,
    });
    const worker = new PlaceWorker({
      destination,
      awayRetryMs: this.#times.awayRetryMs,
      retryMs: this.#times.retryMs,
      now: this.#services.now,
      find: (id) =>
        Promise.resolve(
          this.#wanted().find((agent) => agent.id === id && this.#takes(stored.id, id)) ?? null,
        ),
      onChange: () => {
        this.#say();
      },
      onCopied: (id, at) => {
        status.opened = true;
        // A copy of the chats is no copy of the agent.
        if (this.#guard.role(stored.id, id) === "whole") status.copies[id] = at;
      },
    });
    return { stored, status, worker, forget: destination.forget };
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
      places: Object.fromEntries(this.#places.map((place) => [place.stored.id, place.status])),
    });
  }
}
