// What a backup place keeps of an agent that lives in the same cloud folder:
//   Agent Hub Backup/.agent-hub/lives-here/<agent id>.json   what Agent Hub knows about the agent
//   Agent Hub Backup/.agent-hub/lives-here/<agent id>/       its chats
// The agent's own files are online already. A folder of its own keeps this apart from a full copy that
// an earlier version made: taking one for the other would remove files.
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { z } from "zod";
import type { Agent } from "../../../shared/agents.ts";
import { chatsFolder, type SkippedFile } from "../../../shared/backups.ts";
import { inBackupFolder } from "../../../shared/protection.ts";
import { writeFileAtomic } from "../../state/files.ts";
import type { ChatArchive } from "../chats/index.ts";
import { jsonOf, withChats } from "./chats.ts";
import { mirror, placeFailure } from "./mirror.ts";
import { CopyRecord, recordsFolder, rootOf } from "./place.ts";
import { AgentFailure, Stopped } from "./problems.ts";
import { fullPath, type Scan } from "./scan.ts";

const residentsFolder = "lives-here";

const Resident = CopyRecord.pick({ id: true, name: true, color: true, icon: true, engine: true }).extend({
  // The way from the place to the agent's folder, with forward slashes.
  folder: z.string(),
  // The chats that the person deleted, by their id here, and as "<id of the record>/<chat id>" for one
  // that came from another computer. No later computer brings them back.
  deleted: z.array(z.string()).default([]),
});
type Resident = z.infer<typeof Resident>;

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

// The chats that the person deleted, with those of before. One that is there again, such as after a
// restore, is not deleted any more.
async function deletedOf(
  target: string,
  before: string | null,
  scan: Scan,
  came: Readonly<Record<string, string>>,
): Promise<string[]> {
  const nameOf = (id: string): string => `${chatsFolder}/${id}.json`;
  const dropped = (id: string): boolean => scan.dropped?.has(nameOf(id)) === true;
  const old = Resident.safeParse(jsonOf(before ?? ""));
  const names = await readdir(fullPath(join(target, chatsFolder))).catch(() => []);
  const all = [
    ...(old.success ? old.data.deleted : []),
    ...names.map((name) => name.replace(/\.json$/, "")).filter(dropped),
    // Also one that went before this place ever held it.
    ...Object.entries(came).flatMap(([key, id]) => (dropped(id) ? [key, id] : [])),
  ];
  return [...new Set(all)].filter((id) => !scan.files.has(nameOf(came[id] ?? id)));
}

// Brings the chats of an agent in step. Writes only what changed: the cloud program sends each write.
export async function copyChats(
  place: string,
  agent: Agent,
  options: {
    // The real path of the agent's folder, and of the place.
    readonly real: { readonly agent: string; readonly place: string };
    readonly scan: Scan;
    readonly signal: AbortSignal;
    // The chats that came from other computers, with their ids here.
    readonly came: Readonly<Record<string, string>>;
  },
): Promise<readonly SkippedFile[]> {
  const { real, scan, signal } = options;
  const target = join(folderOf(place), agent.id);
  const file = fullPath(`${target}.json`);
  try {
    const before = await readFile(file, "utf8").catch(() => null);
    const about: Resident = {
      id: agent.id,
      name: agent.name,
      color: agent.color,
      icon: agent.icon,
      engine: agent.engine,
      folder: relative(real.place, real.agent).replaceAll("\\", "/"),
      deleted: await deletedOf(target, before, scan, options.came),
    };
    const text = `${JSON.stringify(about, null, 2)}\n`;
    // First the record: once the copy of a deleted chat is gone, nothing else tells that it was one.
    if (before !== text) await writeFileAtomic(file, text);
    const work = join(rootOf(place), recordsFolder, "copying", `${agent.id}-chats`);
    return (await mirror(agent.folder, target, scan, { work, signal })).skipped;
  } catch (error) {
    if (error instanceof Stopped || error instanceof AgentFailure) throw error;
    throw await placeFailure(error, place);
  }
}

export interface FoundResident extends Pick<Resident, "id" | "name" | "color" | "icon" | "deleted"> {
  // When the record last changed.
  readonly at: number;
  // The agent's folder on this computer.
  readonly folder: string;
  // The folder that holds its chats.
  readonly chats: string;
}

// A cloud folder can hold thousands of folders, and each question to it can be slow.
const mostFolders = 200;

// The folders inside one, without the hidden ones and the backups.
export async function foldersIn(folder: string): Promise<string[]> {
  const names = await readdir(fullPath(folder)).catch(() => []);
  return names
    .filter((name) => !name.startsWith(".") && !inBackupFolder(name))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, mostFolders)
    .map((name) => join(folder, name));
}

// What a place knows about the agents that live beside it, the newest record last. A record that
// cannot be read is left out: its agent is still found by its folder.
export async function residentsIn(place: string): Promise<FoundResident[]> {
  const folder = folderOf(place);
  const names = await readdir(fullPath(folder)).catch(() => []);
  const found = await Promise.all(
    names
      .filter((name) => name.endsWith(".json"))
      .map(async (name) => {
        const file = fullPath(join(folder, name));
        const [text, info] = await Promise.all([
          readFile(file, "utf8").catch(() => ""),
          stat(file).catch(() => null),
        ]);
        const record = Resident.safeParse(jsonOf(text));
        if (!record.success || info === null) return null;
        const { id, name: called, color, icon, deleted } = record.data;
        const resident: FoundResident = {
          id,
          deleted,
          at: info.mtimeMs,
          name: called,
          color,
          icon,
          folder: resolve(place, record.data.folder),
          chats: join(folder, name.slice(0, -".json".length)),
        };
        return resident;
      }),
  );
  return found.filter((each) => each !== null).sort((a, b) => a.at - b.at);
}
