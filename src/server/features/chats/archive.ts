// The way of the chats into a backup and back. A backup takes a copy of each chat that changes only
// when something was said. A restore brings chats back in two steps, so they show only once the
// agent's files are in place.
import type { Agent } from "../../../shared/agents.ts";
import type { Chat } from "../../../shared/chats.ts";
import type { JsonStore } from "../../state/store.ts";
import type { ChatDeps } from "./deps.ts";
import { recoverChat } from "./recover.ts";

export interface ChatCopies {
  // A file for the backup, by chat id. A chat that cannot be read now is not in it.
  readonly files: ReadonlyMap<string, string>;
  // The chats that the person deleted. Only these leave a backup: a chat that is missing for another
  // reason, such as a broken file, keeps its copy.
  readonly deleted: ReadonlySet<string>;
}

// Where a restore puts the chats. The agent is null for a new one, which is not made yet.
export interface ChatsTarget {
  readonly agentId: string | null;
  readonly folder: string;
}

// Chats that a restore brought and nobody sees yet.
export interface HeldChats {
  // They are the chats of this agent now. Never fails: the chats are on the disk already.
  readonly show: (agent: Agent) => Promise<void>;
  // The restore failed: they go again.
  readonly drop: () => Promise<void>;
}

export interface ChatArchive {
  readonly copies: (agentId: string) => Promise<ChatCopies>;
  // Keeps chats of a backup on the disk, hidden. The ones that the target still has are left as they
  // are. All or nothing: a failure leaves none.
  readonly hold: (chats: readonly Chat[], target: ChatsTarget) => Promise<HeldChats>;
}

// A held chat names its folder with this mark before it. After a power cut, the next start shows it
// when an agent has that folder, and else removes it.
const heldMark = "restoring:";
export const heldFolder = (chat: Pick<Chat, "folder">): string | null =>
  chat.folder.startsWith(heldMark) ? chat.folder.slice(heldMark.length) : null;

// What a backup keeps of a chat: what was said. The rest belongs to this computer, and would make a
// new copy each time the person only reads the chat.
export function forBackup(chat: Chat): Chat {
  return { ...chat, agentId: "", folder: "", engine: null, engineSessionId: null, news: 0, seen: 0 };
}

export interface HoldDeps {
  // True for a chat that the target has already.
  readonly isThere: (id: string) => boolean;
  // Every id that has a file, also a file that could not be read.
  readonly taken: ReadonlySet<string>;
  readonly files: Pick<ChatDeps["files"], "open" | "remove">;
  readonly now: string;
  readonly newId: () => string;
  // The chat has its agent now: the list may show it.
  readonly show: (chat: Chat, file: JsonStore<Chat | null>, agent: Agent) => void;
}

// The id of a chat whose own id is in use, such as by the agent that the copy came from. The same
// for the same folder, so a second restore finds what the first one brought.
const otherId = (chat: Chat, target: ChatsTarget): string =>
  new Bun.CryptoHasher("sha256").update(`${target.folder}\0${chat.id}`).digest("hex").slice(0, 32);

export async function holdChats(
  chats: readonly Chat[],
  target: ChatsTarget,
  deps: HoldDeps,
): Promise<HeldChats> {
  const held: { chat: Chat; file: JsonStore<Chat | null> }[] = [];
  const drop = async (): Promise<void> => {
    for (const { chat } of held.splice(0)) await deps.files.remove(chat.id).catch(() => undefined);
  };
  try {
    for (const chat of chats) {
      if (deps.isThere(chat.id)) continue;
      const id = deps.taken.has(chat.id) ? otherId(chat, target) : chat.id;
      if (deps.taken.has(id)) continue;
      const kept: Chat = {
        ...(recoverChat(chat, deps.now, deps.newId) ?? chat),
        id,
        agentId: "",
        folder: `${heldMark}${target.folder}`,
        // The AI's own memory of the chat is not in the backup: it gets the conversation as text.
        engine: null,
        engineSessionId: null,
      };
      const file = deps.files.open(id);
      held.push({ chat: kept, file });
      await file.write(kept);
    }
  } catch (error) {
    await drop();
    throw error;
  }
  return {
    drop,
    show: async (agent) => {
      for (const { chat, file } of held.splice(0)) {
        const shown: Chat = { ...chat, agentId: agent.id, folder: agent.folder };
        deps.show(shown, file, agent);
        // When this fails, such as on a full disk, the next start does it.
        await file.write(shown).catch(() => undefined);
      }
    },
  };
}

// How a chat is after a start: repaired, and with the agent that has its folder now. Null for one that
// a restore brought and never showed, whose agent is not here.
export function chatAtStart(
  chat: Chat,
  agents: readonly Agent[],
  sameFolder: (a: string, b: string) => boolean,
  now: string,
  newId: () => string,
): Chat | null {
  const current = recoverChat(chat, now, newId) ?? chat;
  if (agents.some((agent) => agent.id === chat.agentId)) return current;
  const held = heldFolder(chat);
  const heir = agents.find((agent) => sameFolder(agent.folder, held ?? chat.folder));
  if (held !== null) return heir === undefined ? null : { ...current, agentId: heir.id, folder: heir.folder };
  return heir === undefined ? current : { ...current, agentId: heir.id };
}
