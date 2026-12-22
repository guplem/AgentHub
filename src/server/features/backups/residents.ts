// What a backup place keeps of an agent that lives in the same cloud folder:
//   Agent Hub Backup/.agent-hub/lives-here/<agent id>.json   what Agent Hub knows about the agent
//   Agent Hub Backup/.agent-hub/lives-here/<agent id>/       its chats
// The agent's own files are online already. A folder of its own keeps this apart from a full copy that
// an earlier version made: taking one for the other would remove files.
import { readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import type { SkippedFile } from "../../../shared/backups.ts";
import { writeFileAtomic } from "../../state/files.ts";
import type { ChatArchive } from "../chats/index.ts";
import { withChats } from "./chats.ts";
import { mirror, placeFailure } from "./mirror.ts";
import { type CopyRecord, recordsFolder, rootOf } from "./place.ts";
import { AgentFailure, Stopped } from "./problems.ts";
import { fullPath, type Scan } from "./scan.ts";

const residentsFolder = "lives-here";

type Resident = Pick<CopyRecord, "id" | "name" | "color" | "icon" | "engine"> & {
  // The way from the place to the agent's folder, with forward slashes.
  readonly folder: string;
};

const folderOf = (place: string): string => join(rootOf(place), recordsFolder, residentsFolder);

const nothing: Scan = { files: new Map(), folders: new Set(), unread: [], away: [] };

// Reads the chats of an agent, for a copy that holds nothing else.
export const scanChats = (archive: ChatArchive | null, agentId: string): Promise<Scan> =>
  withChats(nothing, archive, agentId);

// True while the place still holds the record and each of these chats.
export async function hasResident(place: string, agentId: string, scan: Scan): Promise<boolean> {
  const target = join(folderOf(place), agentId);
  const files = [fullPath(`${target}.json`), ...[...scan.files.keys()].map((path) => fullPath(target, path))];
  const found = await Promise.all(files.map((file) => stat(file).catch(() => null)));
  return !found.includes(null);
}

// Brings the chats of an agent in step. Writes only what changed: the cloud program sends each write.
export async function copyChats(
  place: string,
  agent: Agent,
  // The real path of the agent's folder, and of the place.
  real: { readonly agent: string; readonly place: string },
  scan: Scan,
  signal: AbortSignal,
): Promise<readonly SkippedFile[]> {
  const target = join(folderOf(place), agent.id);
  const about: Resident = {
    id: agent.id,
    name: agent.name,
    color: agent.color,
    icon: agent.icon,
    engine: agent.engine,
    folder: relative(real.place, real.agent).replaceAll("\\", "/"),
  };
  const text = `${JSON.stringify(about, null, 2)}\n`;
  try {
    const work = join(rootOf(place), recordsFolder, "copying", `${agent.id}-chats`);
    const { skipped } = await mirror(agent.folder, target, scan, { work, signal });
    const file = fullPath(`${target}.json`);
    if ((await readFile(file, "utf8").catch(() => null)) !== text) await writeFileAtomic(file, text);
    return skipped;
  } catch (error) {
    if (error instanceof Stopped || error instanceof AgentFailure) throw error;
    throw await placeFailure(error, place);
  }
}
