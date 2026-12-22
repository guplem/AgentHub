// The chats in a backup. They live in Agent Hub's own data, and each copy of an agent holds them in a
// folder of their own beside its files: in the live copy, in each day and on GitHub. The agent's own
// folder never gets that folder: a restore takes it out before the files go to their place.
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { Chat } from "../../../shared/chats.ts";
import type { ChatArchive, HeldChats } from "../chats/index.ts";
import { codeOf } from "./problems.ts";
import { removeFolder } from "./restore-files.ts";
import { fullPath, isGone, type Scan } from "./scan.ts";

export const chatsFolder = ".agent-hub-chats";
const inChats = (path: string): boolean => path === chatsFolder || path.startsWith(`${chatsFolder}/`);

// The scan of an agent's folder with the agent's chats. A chat that cannot be read now keeps its
// earlier copy, and so do all of them when nobody can tell what chats there are.
export async function withChats(scan: Scan, archive: ChatArchive | null, agentId: string): Promise<Scan> {
  // A folder of that name in the agent's own folder is an old copy that somebody put there.
  const files = new Map([...scan.files].filter(([path]) => !inChats(path)));
  const folders = new Set([...scan.folders].filter((path) => !inChats(path)));
  const found = await archive?.files(agentId).catch(() => null);
  if (found === null || found === undefined)
    return { ...scan, files, folders, away: [...scan.away, chatsFolder] };
  const elsewhere = new Map<string, string>();
  const unread = [...scan.unread];
  for (const { id, path } of found) {
    const name = `${chatsFolder}/${id}.json`;
    try {
      const info = await stat(fullPath(path));
      files.set(name, { size: info.size, mtimeMs: info.mtimeMs, mode: 0o600 });
      elsewhere.set(name, fullPath(path));
    } catch (error) {
      // A new chat is saved a moment after it shows, and a removed one is gone.
      if (codeOf(error) !== "ENOENT") unread.push(name);
    }
  }
  if (elsewhere.size > 0) folders.add(chatsFolder);
  return { ...scan, files, folders, unread, elsewhere };
}

// Like `isGone`, also for a chat: that one is gone when the agent has it no more.
export async function isGoneFrom(root: string, scan: Scan, path: string): Promise<boolean> {
  if (scan.elsewhere === undefined || !inChats(path)) return isGone(root, path);
  const real = scan.elsewhere.get(path);
  if (real === undefined) return true;
  return stat(real).then(
    () => false,
    (error: unknown) => codeOf(error) === "ENOENT",
  );
}

// Takes the chats out of a copy that just arrived in `stage`, so only the agent's files stay there, and
// keeps them hidden until those files are in place. A file that holds no chat that this version can
// read joins `skipped`, and holds nothing else up. `over` is the agent that the copy goes to, or null
// for a new one.
export async function holdChats(
  archive: ChatArchive | null,
  stage: string,
  over: string | null,
  skipped: string[],
): Promise<HeldChats | null> {
  try {
    const { chats, unread } = await takeChats(stage);
    skipped.push(...unread);
    return (await archive?.hold(chats, over)) ?? null;
  } catch (error) {
    await removeFolder(stage);
    throw error;
  }
}

async function takeChats(stage: string): Promise<{ chats: Chat[]; unread: string[] }> {
  const folder = join(stage, chatsFolder);
  const chats: Chat[] = [];
  const unread: string[] = [];
  const names = await readdir(fullPath(folder)).catch((error: unknown) => {
    if (codeOf(error) === "ENOENT") return [];
    throw error;
  });
  for (const name of names.sort()) {
    const text = await readFile(fullPath(folder, name), "utf8").catch(() => null);
    const chat = text === null ? null : Chat.safeParse(jsonOf(text));
    if (chat?.success === true && name === `${chat.data.id}.json`) chats.push(chat.data);
    else unread.push(`${chatsFolder}/${name}`);
  }
  await removeFolder(folder);
  return { chats, unread };
}

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
