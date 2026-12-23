// The layout of a backup place, on a disk:
//   Agent Hub Backup/<agent>/                     the live copy
//   Agent Hub Backup/history/<agent>/<day>.zip    one copy per day
//   Agent Hub Backup/.agent-hub/<agent>.json      what Agent Hub knows about that copy
// Each agent has its own record, so two computers that share a place never write the same file.
import { runCommand } from "../../platform/command.ts";
import { access, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { AgentColor } from "../../../shared/agent-colors.ts";
import { AgentIcon, EngineName, type Agent } from "../../../shared/agents.ts";
import { backupFolderName } from "../../../shared/protection.ts";
import { busyCodes, renameRetrying, writeFileAtomic } from "../../state/files.ts";
import { folderNameFor } from "../agents/index.ts";
import { mirror, placeFailure, type MirrorOptions, type MirrorResult } from "./mirror.ts";
import { AgentFailure, codeOf, PlaceFailure, Stopped } from "./problems.ts";
import { isInCloudOnly, fullPath, type Scan } from "./scan.ts";
import { zipFolder } from "./zip.ts";

export const recordsFolder = ".agent-hub";
const historyFolder = "history";

export const CopyRecord = z.object({
  id: z.string(),
  name: z.string(),
  color: AgentColor.catch("blue"),
  icon: AgentIcon.catch("bot"),
  engine: EngineName.nullable().catch(null),
  // When the live copy last changed. Null while the first copy runs.
  copiedAt: z.string().nullable(),
  // When the newest daily copy was made.
  historyAt: z.string().nullable(),
  // True while the live copy changes. It stays when a copy broke off: then the live copy is a mix.
  changing: z.boolean().optional(),
  // On GitHub: the newest commit when this agent took its folder. What is older there is of another agent.
  since: z.string().optional().catch(undefined),
  // On GitHub: the folders that the copy had before a change of name, oldest first, each with the last
  // commit that holds it there. The days before the change are found with them.
  earlier: z
    .array(z.object({ folder: z.string(), since: z.string().optional(), commit: z.string() }))
    .optional()
    .catch(undefined),
});
export type CopyRecord = z.infer<typeof CopyRecord>;

export interface FoundCopy {
  // The name of the agent's folder in the backup.
  readonly folder: string;
  // Null when the record is lost. The copy itself is still good.
  readonly record: CopyRecord | null;
  // True while iCloud keeps the record only online.
  readonly away?: boolean;
}

export const rootOf = (place: string): string => join(place, backupFolderName);
export const liveFolder = (root: string, folder: string): string => join(root, folder);
const recordFile = (root: string, folder: string): string => join(root, recordsFolder, `${folder}.json`);
const workFolder = (root: string, agentId: string): string => join(root, recordsFolder, "copying", agentId);
export const historyFile = (root: string, folder: string, day: string): string =>
  join(root, historyFolder, folder, `${day}.zip`);

// The day of a time on this computer's clock, such as "2026-12-21".
export function dayOf(time: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
}

async function isFolder(path: string): Promise<boolean> {
  const found = await stat(fullPath(path)).catch(() => null);
  return found?.isDirectory() === true;
}

// Null when there is no record, or a broken one. Throws when the record is there but cannot be read
// now: taking it for "no record" would start a second copy, or give this one to another agent.
async function readRecord(root: string, folder: string): Promise<CopyRecord | null> {
  let text: string;
  for (let attempt = 1; ; attempt += 1) {
    try {
      text = await readFile(fullPath(recordFile(root, folder)), "utf8");
      break;
    } catch (error) {
      if (codeOf(error) === "ENOENT") return null;
      if (attempt >= 5 || !busyCodes.has(codeOf(error))) throw error;
      await Bun.sleep(attempt * 50);
    }
  }
  try {
    return CopyRecord.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

// The names in a folder. None when the folder does not exist; any other error is an error.
async function namesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(fullPath(folder));
  } catch (error) {
    if (codeOf(error) === "ENOENT") return [];
    throw error;
  }
}

// Asks macOS to load a file that iCloud moved out of the computer. It is there at one of the next tries.
function bringBack(path: string): void {
  if (process.platform !== "darwin") return;
  void runCommand(["brctl", "download", path], { timeoutMs: 20_000 }).catch(() => undefined);
}

// The copies, to find the one of this agent. Without its record, a second copy would start, so it waits
// when the record can be one that is on its way.
async function copiesFor(root: string, agentId: string): Promise<FoundCopy[]> {
  const copies = await findCopies(root);
  const known = copies.some((copy) => copy.record?.id === agentId);
  if (!known && copies.some((copy) => copy.away === true)) throw new PlaceFailure("offline");
  return copies;
}

// Every agent that has a copy in `root`, also one whose record is lost.
export async function findCopies(root: string): Promise<FoundCopy[]> {
  const names = await namesIn(root);
  const found = await Promise.all(
    names.map(async (folder): Promise<FoundCopy | null> => {
      if (folder.startsWith(".") || folder.toLowerCase() === historyFolder) return null;
      if (!(await isFolder(join(root, folder)))) return null;
      const record = await readRecord(root, folder);
      if (record !== null || !(await isInCloudOnly(recordFile(root, folder)))) return { folder, record };
      bringBack(recordFile(root, folder));
      return { folder, record, away: true };
    }),
  );
  return found.filter((copy) => copy !== null);
}

// Gives the copy in `folder` to another agent id, so a restored agent goes on in the same copy.
export async function adoptCopy(root: string, folder: string, agentId: string): Promise<void> {
  const record = await readRecord(root, folder);
  if (record === null) return;
  await writeFileAtomic(
    fullPath(recordFile(root, folder)),
    `${JSON.stringify({ ...record, id: agentId }, null, 2)}\n`,
  );
}

// The days with a daily copy, newest first.
export async function historyDays(root: string, folder: string): Promise<string[]> {
  const names = await namesIn(join(root, historyFolder, folder));
  return names
    .filter((name) => /^\d{4}-\d\d-\d\d\.zip$/.test(name))
    .map((name) => name.slice(0, 10))
    .sort()
    .reverse();
}

// The days to remove: older than `keep` days, but for the newest one of those. It holds how the
// agent was at the start of the kept days, when nothing changed since.
export function daysToRemove(days: readonly string[], today: Date, keep: number): string[] {
  const first = new Date(today);
  first.setDate(first.getDate() - (keep - 1));
  const limit = dayOf(first);
  return [...days]
    .sort()
    .reverse()
    .filter((day) => day < limit)
    .slice(1);
}

// The folder name for an agent: the one it has, else one from its name that nobody uses.
export function pickFolder(agent: Pick<Agent, "id" | "name">, taken: readonly FoundCopy[]): string {
  const own = taken.find((copy) => copy.record?.id === agent.id);
  return own?.folder ?? newFolder(agent.name, taken);
}

function newFolder(agentName: string, taken: readonly FoundCopy[]): string {
  const used = new Set([historyFolder, ...taken.map((copy) => copy.folder.normalize("NFC").toLowerCase())]);
  const base = folderNameFor(agentName);
  for (let count = 1; ; count += 1) {
    const name = count === 1 ? base : `${base} (${count})`;
    if (!used.has(name.normalize("NFC").toLowerCase())) return name;
  }
}

const exists = (path: string): Promise<boolean> =>
  access(fullPath(path)).then(
    () => true,
    () => false,
  );

// Gives the copy of an agent the agent's new name, so the person finds it. The live copy moves last:
// until then the old name still counts, and the next pass finishes what a crash broke off.
async function renameCopy(root: string, from: string, to: string, record: CopyRecord): Promise<void> {
  await writeFileAtomic(fullPath(recordFile(root, to)), `${JSON.stringify(record, null, 2)}\n`);
  const [oldHistory, newHistory] = [from, to].map((name) => join(root, historyFolder, name));
  if (oldHistory !== undefined && newHistory !== undefined && (await exists(oldHistory))) {
    if (!(await exists(newHistory))) await renameRetrying(fullPath(oldHistory), fullPath(newHistory));
  }
  await renameRetrying(fullPath(join(root, from)), fullPath(join(root, to)));
  await rm(fullPath(recordFile(root, from)), { force: true });
}

// The folder of an agent's copy, or null when it has none yet.
export async function ownFolder(place: string, agentId: string): Promise<string | null> {
  const root = rootOf(place);
  try {
    return (await copiesFor(root, agentId)).find((copy) => copy.record?.id === agentId)?.folder ?? null;
  } catch (error) {
    throw await placeFailure(error, place);
  }
}

// Makes the place ready. A place that had copies and holds none now is not filled again by itself:
// it may be another disk with the same letter.
export async function openPlace(place: string, hadCopies: boolean): Promise<void> {
  if (!(await isFolder(place))) throw new PlaceFailure("offline");
  const records = join(rootOf(place), recordsFolder);
  if (await isFolder(records)) return;
  if (hadCopies) throw new PlaceFailure("changed");
  try {
    await mkdir(fullPath(records), { recursive: true });
  } catch (error) {
    throw await placeFailure(error, place);
  }
}

export interface LiveCopy extends MirrorResult {
  readonly folder: string;
}

// Who takes a folder name in a backup folder, one after another. Two people of one Agent Hub can keep
// their copies in the same place, and both can have an agent with the same name.
const claims = new Map<string, Promise<unknown>>();

async function claiming<T>(root: string, work: () => Promise<T>): Promise<T> {
  const next = (claims.get(root) ?? Promise.resolve()).then(work);
  const settled = next.catch(() => undefined);
  claims.set(root, settled);
  try {
    return await next;
  } finally {
    if (claims.get(root) === settled) claims.delete(root);
  }
}

interface Claimed {
  readonly folder: string;
  readonly record: CopyRecord;
  readonly save: (next: CopyRecord) => Promise<void>;
}

// The folder of an agent's live copy, under the name that the agent has now. Its record is written.
async function claimFolder(root: string, agent: Agent): Promise<Claimed> {
  const copies = await copiesFor(root, agent.id);
  let folder = pickFolder(agent, copies);
  const old = await readRecord(root, folder);
  if (old !== null && old.name !== agent.name && folderNameFor(old.name) !== folderNameFor(agent.name)) {
    const next = newFolder(agent.name, copies);
    // A folder that another program holds keeps its old name, and takes the new one later.
    const moved = await renameCopy(root, folder, next, old).then(
      () => true,
      () => false,
    );
    if (moved) folder = next;
  }
  const before = await readRecord(root, folder);
  const about = {
    id: agent.id,
    name: agent.name,
    color: agent.color,
    icon: agent.icon,
    engine: agent.engine,
  };
  const record: CopyRecord = { copiedAt: null, historyAt: null, ...before, ...about };
  let saved = before;
  const save = async (next: CopyRecord): Promise<void> => {
    if (JSON.stringify(next) !== JSON.stringify(saved)) {
      await writeFileAtomic(fullPath(recordFile(root, folder)), `${JSON.stringify(next, null, 2)}\n`);
      saved = next;
    }
  };
  // The record comes first, so a first copy that breaks off keeps its folder.
  await save(record);
  // The next one who looks for a free name must see it.
  await mkdir(fullPath(liveFolder(root, folder)), { recursive: true });
  return { folder, record, save };
}

// Brings the live copy of an agent in step with its folder, which was read as `want`.
export async function copyLive(
  place: string,
  agent: Agent,
  want: Scan,
  now: Date,
  options: Omit<MirrorOptions, "work"> = {},
): Promise<LiveCopy> {
  const root = rootOf(place);
  try {
    const { folder, record, save } = await claiming(root, () => claimFolder(root, agent));
    const result = await mirror(agent.folder, liveFolder(root, folder), want, {
      ...options,
      work: workFolder(root, agent.id),
      onChange: () => save({ ...record, changing: true }),
    });
    const changed = result.copied > 0 || result.removed > 0 || record.copiedAt === null;
    const { changing, ...whole } = record;
    const copiedAt = changed || changing === true ? now.toISOString() : record.copiedAt;
    await save({ ...whole, copiedAt });
    return { ...result, folder };
  } catch (error) {
    if (error instanceof Stopped || error instanceof AgentFailure) throw error;
    throw await placeFailure(error, place);
  }
}

// Removes the daily copies that are too old. This comes before new copies, so a full disk gets room.
export async function dropOldDays(place: string, folder: string, now: Date, keep: number): Promise<void> {
  const root = rootOf(place);
  try {
    for (const day of daysToRemove(await historyDays(root, folder), now, keep)) {
      await rm(fullPath(historyFile(root, folder, day)), { force: true }).catch(() => undefined);
    }
  } catch (error) {
    throw await placeFailure(error, place);
  }
}

// Makes the daily copy when today has none and something changed since the last one. A day that
// cannot be made, such as one file over the size that the disk takes, does not stop the live copy:
// false tells that today has none.
export async function keepHistory(
  place: string,
  folder: string,
  now: Date,
  signal?: AbortSignal,
): Promise<boolean> {
  const root = rootOf(place);
  try {
    const record = await readRecord(root, folder);
    const days = await historyDays(root, folder);
    const today = dayOf(now);
    const lastAt = days.length === 0 ? null : (record?.historyAt ?? null);
    const due = !days.includes(today) && (lastAt === null || (record?.copiedAt ?? "") > lastAt);
    if (record !== null && due) {
      const work = workFolder(root, record.id);
      const file = historyFile(root, folder, today);
      try {
        await mkdir(fullPath(work), { recursive: true });
        await mkdir(fullPath(join(root, historyFolder, folder)), { recursive: true });
        try {
          await zipFolder(liveFolder(root, folder), join(work, "day.zip"), signal);
        } catch (error) {
          const failure = await placeFailure(error, place);
          if (error instanceof Stopped || failure.reason !== "cannot-write") throw error;
          return false;
        }
        await renameRetrying(fullPath(join(work, "day.zip")), fullPath(file));
      } finally {
        await rm(fullPath(work), { recursive: true, force: true }).catch(() => undefined);
      }
      const next: CopyRecord = { ...record, historyAt: now.toISOString() };
      await writeFileAtomic(fullPath(recordFile(root, folder)), `${JSON.stringify(next, null, 2)}\n`);
    }
    return true;
  } catch (error) {
    if (error instanceof Stopped) throw error;
    throw await placeFailure(error, place);
  }
}
