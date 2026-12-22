// The chats in a backup. They live in Agent Hub's own data, and each copy of an agent holds them in a
// folder of their own beside its files: in the live copy, in each day and on GitHub. The agent's own
// folder never gets that folder: a restore takes it out before the files go to their place.
import { readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { chatsFolder } from "../../../shared/backups.ts";
import { Chat } from "../../../shared/chats.ts";
import type { ChatArchive, ChatsTarget, HeldChats } from "../chats/index.ts";
import { codeOf } from "./problems.ts";
import { removeFolder } from "./restore-files.ts";
import { fullPath, isGone, type Scan } from "./scan.ts";

const inChats = (path: string): boolean => path === chatsFolder || path.startsWith(`${chatsFolder}/`);

// The scan of an agent's folder with the agent's chats. A chat that is not there keeps its copy,
// unless the person deleted it, and so do all of them when nobody can tell what chats there are.
export async function withChats(scan: Scan, archive: ChatArchive | null, agentId: string): Promise<Scan> {
  // A folder of that name in the agent's own folder is an old copy that somebody put there.
  const files = new Map([...scan.files].filter(([path]) => !inChats(path)));
  const folders = new Set([...scan.folders].filter((path) => !inChats(path)));
  const found = await archive?.copies(agentId).catch(() => null);
  if (found === null || found === undefined)
    return { ...scan, files, folders, away: [...scan.away, chatsFolder] };
  const elsewhere = new Map<string, string>();
  for (const [id, path] of found.files) {
    const info = await stat(fullPath(path)).catch(() => null);
    if (info === null) continue;
    const name = nameOf(id);
    files.set(name, { size: info.size, mtimeMs: info.mtimeMs, mode: 0o600 });
    elsewhere.set(name, fullPath(path));
  }
  if (elsewhere.size > 0) folders.add(chatsFolder);
  return { ...scan, files, folders, elsewhere, dropped: new Set([...found.deleted].map(nameOf)) };
}

const nameOf = (id: string): string => `${chatsFolder}/${id}.json`;

// Like `isGone`, also for a chat: that one is gone only when the person deleted it.
export function isGoneFrom(root: string, scan: Scan, path: string): Promise<boolean> {
  if (!inChats(path)) return isGone(root, path);
  // A plain folder, such as one that holds an arrived copy, has its chats in it.
  if (scan.elsewhere === undefined)
    return scan.away.includes(chatsFolder) ? Promise.resolve(false) : isGone(root, path);
  return Promise.resolve(!scan.elsewhere.has(path) && scan.dropped?.has(path) === true);
}

// Takes the chats out of a copy that just arrived in `stage`, so only the agent's files stay there, and
// keeps them hidden until those files are in place. A file that holds no chat that this version can
// read joins `skipped`, and holds nothing else up.
export async function holdChats(
  archive: ChatArchive | null,
  stage: string,
  target: ChatsTarget,
  skipped: string[],
): Promise<HeldChats | null> {
  try {
    const { chats, unread } = await takeChats(stage);
    skipped.push(...unread);
    return (await archive?.hold(chats, target)) ?? null;
  } catch (error) {
    await removeFolder(stage);
    throw error;
  }
}

async function takeChats(stage: string): Promise<{ chats: Chat[]; unread: string[] }> {
  const found = await readChats(stage);
  // An antivirus can hold a file that just arrived. The folder must not go on with the agent's files.
  await rm(fullPath(join(stage, chatsFolder)), {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 100,
  });
  return found;
}

// The chats that a copy holds. A file that this version cannot read is in `unread`.
export async function readChats(
  copy: string,
  // The ids of chats that nobody needs, so their files stay closed.
  skip: (id: string) => boolean = () => false,
): Promise<{ chats: Chat[]; unread: string[] }> {
  const folder = join(copy, chatsFolder);
  const chats: Chat[] = [];
  const unread: string[] = [];
  const names = await readdir(fullPath(folder)).catch((error: unknown) => {
    if (codeOf(error) === "ENOENT") return [];
    throw error;
  });
  for (const name of names.sort()) {
    if (skip(name.replace(/\.json$/, ""))) continue;
    const text = await readFile(fullPath(folder, name), "utf8").catch(() => null);
    const chat = text === null ? null : Chat.safeParse(jsonOf(text));
    if (chat?.success === true && name === `${chat.data.id}.json`) chats.push(chat.data);
    else unread.push(`${chatsFolder}/${name}`);
  }
  return { chats, unread };
}

export function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
