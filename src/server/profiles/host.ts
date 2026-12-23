// Runs the profiles: one more server, with its own data home, for each person after the first. They all
// live in this process and share what `Services.main` holds.
import { rm } from "node:fs/promises";
import { agentColors, type AgentColor } from "../../shared/agent-colors.ts";
import {
  mainProfile,
  maxProfiles,
  profilesChanged,
  type CreateProfileBody,
  type Profile,
  type ProfileProblem,
} from "../../shared/profiles.ts";
import { HttpError } from "../http/router.ts";
import { isPortFree, nextFreePort } from "../platform/port.ts";
import type { Profiles, Services } from "../services.ts";
import { agenthubPaths, type AgentHubPaths } from "../state/paths.ts";
import type { JsonStore } from "../state/store.ts";
import { profileHome, profilesStore, type StoredProfile, type StoredProfiles } from "./store.ts";

const retryMs = 30_000;
// Long enough for the answer to leave before its server stops.
const closeDelayMs = 200;

const statusOf: Readonly<Record<ProfileProblem, number>> = {
  "name-taken": 409,
  "own-name-missing": 400,
  "too-many": 409,
  "no-address": 503,
  "wrong-password": 422,
  wait: 429,
  "only-on-computer": 403,
  "main-stays": 409,
  "not-found": 404,
};

// An error answer whose message is the reason, so the page shows its own text for it.
export const profileError = (problem: ProfileProblem): HttpError => new HttpError(statusOf[problem], problem);

export interface OpenProfile {
  readonly services: Services;
  readonly port: number;
  readonly stop: () => Promise<void>;
  // After the stop: takes away what a feature keeps outside the data home.
  readonly forget: () => Promise<void>;
}

const same = (a: string, b: string): boolean => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

const folderSafe = (name: string): string =>
  name
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim() || "2";

function agentsFolder(name: string, others: readonly StoredProfile[]): string {
  const base = `Agents - ${folderSafe(name)}`;
  for (let count = 1; ; count += 1) {
    const folder = count === 1 ? base : `${base} (${String(count)})`;
    if (!others.some((other) => same(other.folder, folder))) return folder;
  }
}

function freeColor(state: StoredProfiles): AgentColor {
  const used = new Set([state.main.color, ...state.others.map((other) => other.color)]);
  return agentColors.find((color) => !used.has(color)) ?? "teal";
}

export class ProfileHost implements Profiles {
  #main: OpenProfile | null = null;
  readonly #open = new Map<string, OpenProfile>();
  #store: JsonStore<StoredProfiles> | null = null;
  #timer: ReturnType<typeof setInterval> | null = null;
  // Opening, closing and moving run one after another.
  #turn: Promise<unknown> = Promise.resolve();
  #ended = false;

  constructor(private readonly openOne: (profile: StoredProfile, main: Services) => Promise<OpenProfile>) {}

  // The first profile runs. The others open now, and one that cannot is tried again later.
  async start(main: OpenProfile): Promise<void> {
    this.#main = main;
    await this.#openAll();
    this.#timer = setInterval(() => void this.#openAll().catch(() => undefined), retryMs);
    this.#timer.unref();
  }

  async stop(): Promise<void> {
    this.#ended = true;
    if (this.#timer !== null) clearInterval(this.#timer);
    await this.#turn;
    const open = [...this.#open.values()];
    this.#open.clear();
    await Promise.all(open.map((each) => each.stop()));
  }

  async list(): Promise<Profile[]> {
    const { main, others } = await this.#stored().read();
    return [
      {
        id: mainProfile,
        name: main.name,
        color: main.color,
        port: this.#mainNow().port,
        hasPassword: main.password !== null,
        open: true,
      },
      ...others.map(({ id, name, color, port, password }) => ({
        id,
        name,
        color,
        port,
        hasPassword: password !== null,
        open: this.#open.has(id),
      })),
    ];
  }

  async create(from: string, body: CreateProfileBody, hash: string | null): Promise<Profile> {
    const id = crypto.randomUUID().slice(0, 8);
    await this.#stored().update((state) => {
      const own = this.#nameOf(state, from) ?? body.mine;
      if (own === undefined) throw profileError("own-name-missing");
      if (state.others.length + 1 >= maxProfiles) throw profileError("too-many");
      const named = this.#change(state, from, (each) => ({
        ...each,
        name: own,
        password: hash ?? each.password,
      }));
      const names = [named.main.name, ...named.others.map((other) => other.name)];
      if (names.some((name) => name !== null && same(name, body.name))) throw profileError("name-taken");
      const profile: StoredProfile = {
        id,
        name: body.name,
        color: freeColor(named),
        password: null,
        port: this.#freePort(named),
        folder: agentsFolder(body.name, named.others),
      };
      return { ...named, others: [...named.others, profile] };
    });
    await this.#openAll();
    this.#changed();
    return this.#view(id);
  }

  async rename(id: string, name: string): Promise<Profile> {
    await this.#stored().update((state) => {
      const taken = [{ id: mainProfile, name: state.main.name }, ...state.others].some(
        (other) => other.id !== id && other.name !== null && same(other.name, name),
      );
      if (taken) throw profileError("name-taken");
      return this.#change(state, id, (each) => ({ ...each, name }));
    });
    this.#changed();
    return this.#view(id);
  }

  async setPassword(id: string, hash: string | null): Promise<void> {
    await this.#stored().update((state) => this.#change(state, id, (each) => ({ ...each, password: hash })));
    this.#changed();
  }

  async passwordOf(id: string): Promise<string | null> {
    const { main, others } = await this.#stored().read();
    return id === mainProfile ? main.password : (others.find((other) => other.id === id)?.password ?? null);
  }

  // Takes a profile away with its data home. The folders of its agents and its backups stay.
  async remove(id: string): Promise<void> {
    if (id === mainProfile) throw profileError("main-stays");
    await this.#view(id);
    await this.#stored().update((state) => ({
      ...state,
      others: state.others.filter((other) => other.id !== id),
    }));
    this.#changed();
    void this.#inTurn(async () => {
      await Bun.sleep(closeDelayMs);
      const open = this.#open.get(id);
      this.#open.delete(id);
      // With no chance to take back its address and its token, its data stays.
      if (open === undefined) throw new Error("the profile was not open");
      await open.stop();
      await open.forget();
      await rm(profileHome(this.#mainNow().services.paths, id), {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
    }).catch((error: unknown) => {
      process.stderr.write(`A removed profile left files behind: ${String(error)}\n`);
    });
  }

  // Gives a profile that does not run another port, after the person asked for it.
  async moveAddress(id: string): Promise<Profile> {
    await this.#inTurn(async () => {
      if (this.#open.has(id)) return;
      await this.#stored().update((state) => ({
        ...state,
        others: state.others.map((other) =>
          other.id === id ? { ...other, port: this.#freePort(state) } : other,
        ),
      }));
    });
    await this.#openAll();
    return this.#view(id);
  }

  async othersOf(id: string): Promise<AgentHubPaths[]> {
    const { paths } = this.#mainNow().services;
    const { others } = await this.#stored().read();
    const homes = others.map((other) => ({ id: other.id, home: profileHome(paths, other.id) }));
    return [{ id: mainProfile, home: paths.home }, ...homes]
      .filter((each) => each.id !== id)
      .map((each) => agenthubPaths(each.home));
  }

  // The profiles after the first one that run now.
  open(): Services[] {
    return [...this.#open.values()].map((each) => each.services);
  }

  #mainNow(): OpenProfile {
    if (this.#main === null) throw new Error("The profiles have not started.");
    return this.#main;
  }

  #stored(): JsonStore<StoredProfiles> {
    this.#store ??= profilesStore(this.#mainNow().services.paths);
    return this.#store;
  }

  async #view(id: string): Promise<Profile> {
    const found = (await this.list()).find((each) => each.id === id);
    if (found === undefined) throw profileError("not-found");
    return found;
  }

  #nameOf(state: StoredProfiles, id: string): string | undefined {
    if (id === mainProfile) return state.main.name ?? undefined;
    return state.others.find((other) => other.id === id)?.name;
  }

  #change(
    state: StoredProfiles,
    id: string,
    change: <T extends { name: string | null; password: string | null }>(each: T) => T,
  ): StoredProfiles {
    if (id === mainProfile) return { ...state, main: change(state.main) };
    return { ...state, others: state.others.map((other) => (other.id === id ? change(other) : other)) };
  }

  #freePort(state: StoredProfiles): number {
    const taken = new Set(state.others.map((other) => other.port));
    const port = nextFreePort(this.#mainNow().port + 1, (each) => !taken.has(each) && isPortFree(each));
    if (port === null) throw profileError("no-address");
    return port;
  }

  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#turn.then(work);
    this.#turn = next.catch(() => undefined);
    return next;
  }

  // One profile that does not open never stops the others.
  #openAll(): Promise<void> {
    return this.#inTurn(async () => {
      for (const profile of (await this.#stored().read()).others) {
        if (this.#ended || this.#open.has(profile.id) || !isPortFree(profile.port)) continue;
        try {
          this.#open.set(profile.id, await this.openOne(profile, this.#mainNow().services));
          this.#changed();
        } catch (error) {
          process.stderr.write(`A profile did not open: ${String(error)}\n`);
        }
      }
    });
  }

  #changed(): void {
    for (const { services } of [this.#mainNow(), ...this.#open.values()])
      services.bus.publish(profilesChanged, {});
  }
}

export const pathsOfProfile = (main: Services, id: string): Services["paths"] =>
  agenthubPaths(profileHome(main.paths, id));
