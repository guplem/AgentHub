// The way of the chats into a backup and back. A copy takes the files as they are; a restore brings
// chats back in two steps, so they show only once the agent's files are in place.
import type { Agent } from "../../../shared/agents.ts";
import type { Chat } from "../../../shared/chats.ts";
import type { JsonStore } from "../../state/store.ts";
import { recoverChat } from "./recover.ts";

export interface ChatFile {
  readonly id: string;
  readonly path: string;
}

// Chats that a restore brought and nobody sees yet.
export interface HeldChats {
  // They are the chats of this agent now.
  readonly show: (agent: Agent) => Promise<void>;
  // The restore failed: they go again.
  readonly drop: () => Promise<void>;
}

export interface ChatArchive {
  // The files of an agent's chats.
  readonly files: (agentId: string) => Promise<ChatFile[]>;
  // Keeps chats of a backup on the disk, hidden. The ones that agent `over` still has are left as
  // they are. All or nothing: a failure leaves none.
  readonly hold: (chats: readonly Chat[], over: string | null) => Promise<HeldChats>;
}

// Stands in for the folder of a held chat. No real path looks like it.
const heldMark = "restoring:";
export const isHeld = (chat: Pick<Chat, "folder">): boolean => chat.folder.startsWith(heldMark);

export interface HoldDeps {
  // The agent of a chat that is here now, or null.
  readonly ownerOf: (id: string) => string | null;
  readonly open: (id: string) => JsonStore<Chat | null>;
  readonly remove: (id: string) => Promise<void>;
  readonly now: string;
  readonly newId: () => string;
  // The chat is on the disk with its agent: the list may show it.
  readonly show: (chat: Chat, agent: Agent) => void;
}

export async function holdChats(
  chats: readonly Chat[],
  over: string | null,
  deps: HoldDeps,
): Promise<HeldChats> {
  const folder = `${heldMark}${deps.newId()}`;
  const held: Chat[] = [];
  const drop = async (): Promise<void> => {
    for (const { id } of held.splice(0)) await deps.remove(id).catch(() => undefined);
  };
  try {
    for (const chat of chats) {
      const owner = deps.ownerOf(chat.id);
      if (owner !== null && owner === over) continue;
      const kept: Chat = {
        ...(recoverChat(chat, deps.now, deps.newId) ?? chat),
        // The agent that the copy came from may still be here, with the same chats.
        id: owner === null ? chat.id : deps.newId(),
        agentId: "",
        folder,
        // The AI's own memory of the chat is not in the backup: it gets the conversation as text.
        engine: null,
        engineSessionId: null,
      };
      held.push(kept);
      await deps.open(kept.id).write(kept);
    }
  } catch (error) {
    await drop();
    throw error;
  }
  return {
    drop,
    show: async (agent) => {
      for (const chat of held.splice(0)) {
        const shown: Chat = { ...chat, agentId: agent.id, folder: agent.folder };
        await deps.open(chat.id).write(shown);
        deps.show(shown, agent);
      }
    },
  };
}
