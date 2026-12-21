// The layout of a backup place, on a disk:
//   Agent Hub Backup/<agent>/                     the live copy
//   Agent Hub Backup/history/<agent>/<day>.zip    one copy per day
//   Agent Hub Backup/.agent-hub/<agent>.json      what Agent Hub knows about that copy
// Each agent has its own record, so two computers that share a place never write the same file.
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { AgentColor } from "../../../shared/agent-colors.ts";
import { AgentIcon, EngineName, type Agent } from "../../../shared/agents.ts";
import { renameRetrying, writeFileAtomic } from "../../state/files.ts";
import { folderNameFor } from "../agents/index.ts";
import { mirror, placeFailure, type MirrorOptions, type MirrorResult } from "./mirror.ts";
import { PlaceFailure, Stopped } from "./problems.ts";
import { fullPath, type Scan } from "./scan.ts";
import { zipFolder } from "./zip.ts";

export const backupFolderName = "Agent Hub Backup";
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
});
export type CopyRecord = z.infer<typeof CopyRecord>;

export interface FoundCopy {
  // The name of the agent's folder in the backup.
  readonly folder: string;
  // Null when the record is lost. The copy itself is still good.
  readonly record: CopyRecord | null;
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

async function readRecord(root: string, folder: string): Promise<CopyRecord | null> {
  try {
    return CopyRecord.parse(JSON.parse(await readFile(fullPath(recordFile(root, folder)), "utf8")));
  } catch {
    return null;
  }
}

// Every agent that has a copy in `root`, also one whose record is lost.
export async function findCopies(root: string): Promise<FoundCopy[]> {
  const names = await readdir(fullPath(root)).catch(() => []);
  const found = await Promise.all(
    names.map(async (folder): Promise<FoundCopy | null> => {
      if (folder.startsWith(".") || folder.toLowerCase() === historyFolder) return null;
      if (!(await isFolder(join(root, folder)))) return null;
      return { folder, record: await readRecord(root, folder) };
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
  const names = await readdir(fullPath(join(root, historyFolder, folder))).catch(() => []);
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
  if (own !== undefined) return own.folder;
  const used = new Set([historyFolder, ...taken.map((copy) => copy.folder.normalize("NFC").toLowerCase())]);
  const base = folderNameFor(agent.name);
  for (let count = 1; ; count += 1) {
    const name = count === 1 ? base : `${base} (${count})`;
    if (!used.has(name.normalize("NFC").toLowerCase())) return name;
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
    const folder = pickFolder(agent, await findCopies(root));
    const before = await readRecord(root, folder);
    const about = {
      id: agent.id,
      name: agent.name,
      color: agent.color,
      icon: agent.icon,
      engine: agent.engine,
    };
    const record: CopyRecord = { copiedAt: null, historyAt: null, ...before, ...about };
    const save = async (next: CopyRecord): Promise<void> => {
      if (JSON.stringify(next) !== JSON.stringify(before)) {
        await writeFileAtomic(fullPath(recordFile(root, folder)), `${JSON.stringify(next, null, 2)}\n`);
      }
    };
    // The record comes first, so a first copy that breaks off keeps its folder.
    await save(record);
    const result = await mirror(agent.folder, liveFolder(root, folder), want, {
      ...options,
      work: workFolder(root, agent.id),
    });
    const changed = result.copied > 0 || result.removed > 0 || record.copiedAt === null;
    if (changed) await save({ ...record, copiedAt: now.toISOString() });
    return { ...result, folder };
  } catch (error) {
    if (error instanceof Stopped) throw error;
    throw await placeFailure(error, place);
  }
}

// Makes the daily copy when today has none and something changed since the last one, and removes
// the old ones.
export async function keepHistory(
  place: string,
  folder: string,
  now: Date,
  keep: number,
  signal?: AbortSignal,
): Promise<void> {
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
        await zipFolder(liveFolder(root, folder), join(work, "day.zip"), signal);
        await renameRetrying(fullPath(join(work, "day.zip")), fullPath(file));
      } finally {
        await rm(fullPath(work), { recursive: true, force: true }).catch(() => undefined);
      }
      const next: CopyRecord = { ...record, historyAt: now.toISOString() };
      await writeFileAtomic(fullPath(recordFile(root, folder)), `${JSON.stringify(next, null, 2)}\n`);
      days.push(today);
    }
    for (const day of daysToRemove(days, now, keep)) {
      await rm(fullPath(historyFile(root, folder, day)), { force: true }).catch(() => undefined);
    }
  } catch (error) {
    if (error instanceof Stopped) throw error;
    throw await placeFailure(error, place);
  }
}
