// Which copies an agent gets, and what protects it, from the places on the disk. Pure rules: every
// path here is real and absolute, in the form of the system that `windows` names.
import { posix, win32 } from "node:path";
import { mayBeOneDisk } from "../../platform/windows-facts.ts";
import type { Protection, SyncProgram } from "../../../shared/protection.ts";

// A folder that a program keeps online.
export interface SyncedRoot {
  readonly program: SyncProgram;
  readonly path: string;
}

export interface PlaceSpot {
  // "computer": the daily copies in Agent Hub's own data.
  readonly kind: "folder" | "github" | "computer";
  readonly path: string;
  // Which disk holds it. Null when nobody can tell.
  readonly disk: string | null;
}

export interface AgentSpot {
  readonly path: string;
  readonly disk: string | null;
  readonly ownRemote: boolean;
  // True when a link in the folder leads out of the cloud folder. A cloud program does not follow it.
  readonly linksOut: boolean;
}

export interface Surrounding {
  readonly windows: boolean;
  readonly synced: readonly SyncedRoot[];
  // The places that take copies of the agent now. None when its copies are off.
  readonly places: readonly PlaceSpot[];
}

// What a place keeps of an agent. "chats": the agent's files are in the same cloud already, so only
// its chats go there.
export type Role = "whole" | "chats" | "none";

export function holds(folder: string, path: string, windows: boolean): boolean {
  const { relative, isAbsolute, sep } = windows ? win32 : posix;
  const back = relative(folder, path);
  return back === "" || (back !== ".." && !back.startsWith(`..${sep}`) && !isAbsolute(back));
}

// iCloud never sends a file or a folder whose name ends in ".nosync".
export const neverInICloud = (name: string): boolean => name.toLowerCase().endsWith(".nosync");

const staysHere = (root: SyncedRoot, path: string): boolean =>
  root.program === "icloud" && path.slice(root.path.length).split("/").some(neverInICloud);

export function syncedRootOf(
  path: string,
  roots: readonly SyncedRoot[],
  windows: boolean,
): SyncedRoot | null {
  return (
    roots
      .filter((root) => holds(root.path, path, windows) && !staysHere(root, path))
      .sort((a, b) => b.path.length - a.path.length)[0] ?? null
  );
}

// The cloud folder that keeps the whole agent online.
function cloudOf(agent: Pick<AgentSpot, "path" | "linksOut">, around: Surrounding): SyncedRoot | null {
  return agent.linksOut ? null : syncedRootOf(agent.path, around.synced, around.windows);
}

export function roleOf(
  agent: Pick<AgentSpot, "path" | "linksOut">,
  place: PlaceSpot,
  around: Surrounding,
): Role {
  // The cloud program copies a mistake too, so the agent keeps its days on this computer.
  if (place.kind === "computer")
    return syncedRootOf(agent.path, around.synced, around.windows) === null ? "none" : "whole";
  const root = cloudOf(agent, around);
  if (place.kind === "github" || root === null) return "whole";
  // Documents and iCloud Drive are two folders of one iCloud.
  const other = syncedRootOf(place.path, around.synced, around.windows);
  const oneCloud = root.program === "icloud" && other?.program === "icloud";
  return oneCloud || holds(root.path, place.path, around.windows) ? "chats" : "whole";
}

// True when a broken disk of the agent does not take the copy with it.
export function isElsewhere(agent: AgentSpot, place: PlaceSpot, around: Surrounding): boolean {
  if (place.kind === "computer") return false;
  if (place.kind === "github") return true;
  if (syncedRootOf(place.path, around.synced, around.windows) !== null) return true;
  return !mayBeOneDisk(agent.disk, place.disk);
}

export function protectionOf(agent: AgentSpot, around: Surrounding): Protection {
  // GitHub leaves an agent with its own copy alone, chats included.
  const places = around.places.filter((place) => !(place.kind === "github" && agent.ownRemote));
  const away = places.filter((place) => isElsewhere(agent, place, around));
  const chatsHere = away.length === 0;
  const root = cloudOf(agent, around);
  if (root !== null) return { by: "online", program: root.program, chatsHere };
  const by =
    away.length > 0
      ? "copied"
      : agent.ownRemote
        ? "own-copy"
        : places.some((place) => roleOf(agent, place, around) === "whole")
          ? "same-disk"
          : "none";
  return { by, program: null, chatsHere };
}
