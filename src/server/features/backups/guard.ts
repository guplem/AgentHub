// Knows for each agent which place takes what, and what protects it. The manager asks it for each copy.
import { resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import type { FolderAbout, Protection, SyncProgram } from "../../../shared/protection.ts";
import { hasOwnRemote } from "./github/own-remote.ts";
import {
  protectionOf,
  roleOf,
  syncedRootOf,
  type AgentSpot,
  type PlaceSpot,
  type Role,
  type SyncedRoot,
} from "./protection.ts";
import { realOf } from "./scan.ts";
import type { StoredPlace } from "./settings.ts";

// The computer around Agent Hub. A test and the demo bring their own.
export interface Surroundings {
  // The folders that a program keeps online, as real paths.
  readonly synced: () => Promise<readonly SyncedRoot[]>;
  // Which disk holds a path. Null when nobody can tell.
  readonly diskOf: (path: string) => Promise<string | null>;
}

export interface GuardPlace {
  readonly id: string;
  readonly spot: PlaceSpot;
}

interface Known {
  readonly synced: readonly SyncedRoot[];
  readonly places: readonly GuardPlace[];
  readonly agents: ReadonlyMap<
    string,
    { readonly roles: ReadonlyMap<string, Role>; readonly protection: Protection }
  >;
}

const windows = process.platform === "win32";
const unprotected: Protection = { by: "none", program: null, chatsHere: true };

export const realOrGiven = (path: string): Promise<string> => realOf(path).catch(() => resolve(path));

export class Guard {
  readonly #around: Surroundings;
  readonly #computer: string;
  #known: Known = { synced: [], places: [], agents: new Map() };

  constructor(around: Surroundings, computer: string) {
    this.#around = around;
    this.#computer = computer;
  }

  // Looks at the computer again. Nothing changes until all of it is known, and a question that fails
  // keeps its last answer: a moment of no answer must not move the copies of an agent.
  async look(agents: readonly Agent[], places: readonly StoredPlace[], enabled: boolean): Promise<void> {
    const synced = await this.#around.synced().catch(() => this.#known.synced);
    const spots = await Promise.all(
      places.map(async (place): Promise<GuardPlace> => ({ id: place.id, spot: await this.#spotOf(place) })),
    );
    const found = await Promise.all(
      agents.map(async (agent) => {
        const spot = await this.#agentSpot(agent.folder);
        const around = { windows, synced, places: spots.map((place) => place.spot) };
        const roles = new Map(spots.map((place) => [place.id, roleOf(spot, place.spot, around)]));
        const counted = enabled && agent.backup ? around : { ...around, places: [] };
        return [agent.id, { roles, protection: protectionOf(spot, counted) }] as const;
      }),
    );
    this.#known = { synced, places: spots, agents: new Map(found) };
  }

  role(placeId: string, agentId: string): Role {
    return this.#known.agents.get(agentId)?.roles.get(placeId) ?? "none";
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
    const spot = await this.#agentSpot(folder);
    const places = enabled ? this.#known.places.map((place) => place.spot) : [];
    const around = { windows, synced: this.#known.synced, places };
    const copies = places.flatMap((place) =>
      place.kind === "computer" ||
      (place.kind === "github" && spot.ownRemote) ||
      roleOf(spot, place, around) !== "whole"
        ? []
        : [{ kind: place.kind, path: place.path }],
    );
    return { protection: protectionOf(spot, around), copies, enabled };
  }

  async #agentSpot(folder: string): Promise<AgentSpot> {
    const path = await realOrGiven(folder);
    const [disk, ownRemote] = await Promise.all([this.#diskOf(path), hasOwnRemote(path).catch(() => false)]);
    return { path, disk, ownRemote };
  }

  async #spotOf(place: StoredPlace): Promise<PlaceSpot> {
    if (place.kind === "github") return { kind: "github", path: `${place.owner}/${place.name}`, disk: null };
    const path = await realOrGiven(place.path);
    return {
      kind: place.id === this.#computer ? "computer" : "folder",
      path,
      disk: await this.#diskOf(path),
    };
  }

  #diskOf(path: string): Promise<string | null> {
    return this.#around.diskOf(path).catch(() => null);
  }
}
