// Knows for each agent which place takes what, and what protects it. The manager asks it for each copy.
import { resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import type { AgentsHome, FolderAbout, Protection, SyncProgram } from "../../../shared/protection.ts";
import { hasOwnRemote } from "./github/own-remote.ts";
import { hasLinkOut } from "./links.ts";
import {
  holds,
  isElsewhere,
  protectionOf,
  roleOf,
  syncedRootOf,
  type AgentSpot,
  type PlaceSpot,
  type Role,
  type SyncedRoot,
} from "./protection.ts";
import { realOf } from "./scan.ts";
import { mayBeOneDisk } from "../../platform/windows-facts.ts";
import type { StoredPlace } from "./settings.ts";

// The computer around Agent Hub. A test and the demo bring their own.
export interface Surroundings {
  // The folders that a program keeps online, as real paths.
  readonly synced: () => Promise<readonly SyncedRoot[]>;
  // Which disk holds a path. Null when nobody can tell.
  readonly diskOf: (path: string) => Promise<string | null>;
  // How long one folder may take to answer. Only a test sets it.
  readonly answerMs?: number;
}

export interface GuardPlace {
  readonly id: string;
  readonly spot: PlaceSpot;
}

interface ToLook {
  readonly agents: readonly Agent[];
  readonly places: readonly StoredPlace[];
  readonly enabled: boolean;
  // The folders that the person says a program keeps online.
  readonly said: readonly string[];
  // Where new agents go.
  readonly home: string;
}

export interface FolderSpot {
  readonly program: SyncProgram | null;
  // The cloud folder that holds it.
  readonly root: string | null;
  readonly sameDisk: boolean;
}

interface Known {
  readonly found: readonly SyncedRoot[];
  readonly home: AgentsHome;
  readonly synced: readonly SyncedRoot[];
  readonly places: readonly GuardPlace[];
  readonly agents: ReadonlyMap<
    string,
    {
      readonly roles: ReadonlyMap<string, Role>;
      // The places that a broken disk of the agent does not take along.
      readonly elsewhere: ReadonlySet<string>;
      readonly protection: Protection;
    }
  >;
}

// A lost network folder can hang for ever. The other places must not wait for it.
const answerMs = 5_000;

const windows = process.platform === "win32";
const unprotected: Protection = { by: "none", program: null, chatsHere: true };

export const realOrGiven = (path: string): Promise<string> => realOf(path).catch(() => resolve(path));

export class Guard {
  readonly #around: Surroundings;
  readonly #computer: string;
  // Agent Hub's own data, which is on the main disk of the computer.
  readonly #data: string;
  readonly #answerMs: number;
  // The last answer for each folder.
  readonly #agentSpots = new Map<string, AgentSpot>();
  readonly #paths = new Map<string, string>();
  readonly #disks = new Map<string, string | null>();
  #known: Known;

  constructor(around: Surroundings, computer: string, data: string) {
    this.#answerMs = around.answerMs ?? answerMs;
    this.#around = around;
    this.#data = data;
    this.#known = {
      found: [],
      synced: [],
      places: [],
      agents: new Map(),
      home: { path: data, protection: unprotected, online: null, sameDisk: true },
    };
    this.#computer = computer;
  }

  // Looks at the computer again. Nothing changes until all of it is known, and a question that fails
  // keeps its last answer: a moment of no answer must not move the copies of an agent.
  async look({ agents, places, enabled, said, home }: ToLook): Promise<void> {
    const found = await this.#around.synced().catch(() => this.#known.found);
    const synced = [...found];
    for (const folder of said) {
      const path = await realOrGiven(folder);
      if (syncedRootOf(path, found, windows) === null) synced.push({ program: "other", path });
    }
    const spots = await Promise.all(
      places.map(async (place): Promise<GuardPlace> => ({ id: place.id, spot: await this.#spotOf(place) })),
    );
    const known = await Promise.all(
      agents.map(async (agent) => {
        const spot = await this.#agentSpot(agent.folder, synced);
        const around = { windows, synced, places: spots.map((place) => place.spot) };
        const roles = new Map(spots.map((place) => [place.id, roleOf(spot, place.spot, around)]));
        const counted = enabled && agent.backup ? around : { ...around, places: [] };
        const elsewhere = new Set(
          spots.filter((place) => isElsewhere(spot, place.spot, around)).map((place) => place.id),
        );
        return [agent.id, { roles, elsewhere, protection: protectionOf(spot, counted) }] as const;
      }),
    );
    const { program, sameDisk } = await this.#spotAt(home, synced);
    const picked = enabled ? spots.map((place) => place.spot).filter(({ kind }) => kind !== "computer") : [];
    const protection = protectionOf(await this.#agentSpot(home, synced), {
      windows,
      synced,
      places: picked,
    });
    this.#known = {
      found,
      synced,
      places: spots,
      agents: new Map(known),
      home: { path: home, protection, online: program, sameDisk },
    };
  }

  get home(): AgentsHome {
    return this.#known.home;
  }

  // The cloud folders that Agent Hub found by itself.
  get clouds(): readonly SyncedRoot[] {
    return this.#known.found;
  }

  spotAt(path: string): Promise<FolderSpot> {
    return this.#spotAt(path, this.#known.synced);
  }

  async #spotAt(path: string, synced: readonly SyncedRoot[]): Promise<FolderSpot> {
    const spot = (real: string, mine: string | null, main: string | null): FolderSpot => {
      const root = syncedRootOf(real, synced, windows);
      return {
        program: root?.program ?? null,
        root: root?.path ?? null,
        sameDisk: mayBeOneDisk(mine, main),
      };
    };
    const ask = async (): Promise<FolderSpot> => {
      const real = await realOrGiven(path);
      const data = await realOrGiven(this.#data);
      return spot(real, ...(await Promise.all([this.#diskOf(real), this.#diskOf(data)])));
    };
    return this.#inTime(ask(), () => {
      const real = resolve(path);
      return spot(real, this.#disks.get(real) ?? null, this.#disks.get(resolve(this.#data)) ?? null);
    });
  }

  // True when a place is in this cloud folder already.
  hasPlaceIn(root: string): boolean {
    return this.#known.places.some(({ spot }) => spot.kind === "folder" && holds(root, spot.path, windows));
  }

  role(placeId: string, agentId: string): Role {
    return this.#known.agents.get(agentId)?.roles.get(placeId) ?? "none";
  }

  isElsewhere(placeId: string, agentId: string): boolean {
    return this.#known.agents.get(agentId)?.elsewhere.has(placeId) === true;
  }

  // The program that keeps a place online.
  online(placeId: string): SyncProgram | null {
    const spot = this.#known.places.find((place) => place.id === placeId)?.spot;
    if (spot?.kind !== "folder") return null;
    return syncedRootOf(spot.path, this.#known.synced, windows)?.program ?? null;
  }

  protection(agentId: string): Protection {
    return this.#known.agents.get(agentId)?.protection ?? unprotected;
  }

  // What a folder would mean for an agent in it, with the places of the last look.
  async about(folder: string, enabled: boolean): Promise<FolderAbout> {
    const spot = await this.#agentSpot(folder, this.#known.synced);
    const places = enabled ? this.#known.places.map((place) => place.spot) : [];
    const around = { windows, synced: this.#known.synced, places };
    const copies = places.flatMap((place) =>
      place.kind === "computer" ||
      (place.kind === "github" && spot.ownRemote) ||
      roleOf(spot, place, around) !== "whole"
        ? []
        : [{ kind: place.kind, path: place.path }],
    );
    // The daily copies on this computer come only once the agent is there, and alone they are no backup.
    const picked = { ...around, places: places.filter((place) => place.kind !== "computer") };
    return { protection: protectionOf(spot, picked), copies, enabled };
  }

  async #agentSpot(folder: string, synced: readonly SyncedRoot[]): Promise<AgentSpot> {
    const ask = async (): Promise<AgentSpot> => {
      const path = await realOrGiven(folder);
      const root = syncedRootOf(path, synced, windows);
      const [disk, ownRemote, linksOut] = await Promise.all([
        this.#diskOf(path),
        hasOwnRemote(path).catch(() => false),
        root === null ? false : hasLinkOut(path, root.path, root.program),
      ]);
      const spot: AgentSpot = { path, disk, ownRemote, linksOut };
      this.#agentSpots.set(folder, spot);
      return spot;
    };
    return this.#inTime(ask(), () => {
      const path = resolve(folder);
      return (
        this.#agentSpots.get(folder) ?? {
          path,
          disk: this.#disks.get(path) ?? null,
          ownRemote: false,
          linksOut: false,
        }
      );
    });
  }

  async #spotOf(place: StoredPlace): Promise<PlaceSpot> {
    if (place.kind === "github") return { kind: "github", path: `${place.owner}/${place.name}`, disk: null };
    const kind = place.id === this.#computer ? "computer" : "folder";
    const ask = async (): Promise<PlaceSpot> => {
      const path = await realOrGiven(place.path);
      this.#paths.set(place.path, path);
      return { kind, path, disk: await this.#diskOf(path) };
    };
    return this.#inTime(ask(), () => {
      const path = this.#paths.get(place.path) ?? resolve(place.path);
      return { kind, path, disk: this.#disks.get(path) ?? null };
    });
  }

  async #inTime<T>(work: Promise<T>, last: () => T): Promise<T> {
    const late = Promise.withResolvers<T>();
    const timer = setTimeout(() => {
      late.resolve(last());
    }, this.#answerMs);
    try {
      return await Promise.race([work, late.promise]);
    } finally {
      clearTimeout(timer);
    }
  }

  async #diskOf(path: string): Promise<string | null> {
    try {
      const disk = await this.#around.diskOf(path);
      this.#disks.set(path, disk);
      return disk;
    } catch {
      return this.#disks.get(path) ?? null;
    }
  }
}
