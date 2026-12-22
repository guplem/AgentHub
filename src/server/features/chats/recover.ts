// Reads the chats at the start, and repairs what one looks like after Agent Hub stopped in the middle of its work.
import type { Agent } from "../../../shared/agents.ts";
import { applyChange } from "../../../shared/chat-changes.ts";
import type { Chat, ChatMessage, ChatTurn } from "../../../shared/chats.ts";
import type { JsonStore } from "../../state/store.ts";

// A chat with nothing in it yet.
export function newChat(id: string, agent: Agent, at: string): Chat {
  return {
    id,
    agentId: agent.id,
    folder: agent.folder,
    title: "",
    createdAt: at,
    lastActivityAt: at,
    engine: null,
    engineSessionId: null,
    turns: [],
    queue: [],
    news: 0,
    seen: 0,
  };
}

export function newTurn(
  id: string,
  messages: readonly ChatMessage[],
  at: string,
  retryOf: string | null,
): ChatTurn {
  return {
    id,
    retryOf,
    messages: [...messages],
    blocks: [],
    state: "running",
    failure: null,
    files: [],
    startedAt: at,
    endedAt: null,
  };
}

// Marks a turn that was running as interrupted, so the person can try again. Messages that waited
// for it stay, and join that next try. Nothing starts by itself. Null when the chat needs no repair.
export function recoverChat(chat: Chat, now: string, newId: () => string): Chat | null {
  let last = chat.turns.at(-1);
  let repaired = chat;
  if (last?.state !== "running") {
    // After a failure or a stop, the messages wait for the person. Else a message was kept, but its
    // turn had not started yet.
    if (chat.queue.length === 0 || last?.state === "failed" || last?.state === "stopped") return null;
    last = newTurn(newId(), chat.queue, now, null);
    repaired = applyChange(repaired, { t: "turn-started", turn: last });
    repaired = applyChange(repaired, { t: "queue", queue: [] });
  }
  repaired = applyChange(repaired, {
    t: "turn-ended",
    turnId: last.id,
    state: "failed",
    failure: { kind: "interrupted", detail: "" },
    files: [],
    at: now,
  });
  return applyChange(repaired, { t: "fields", fields: { news: repaired.news + 1 } });
}

// On Windows an antivirus or a backup holds a file for a moment. A chat must not vanish for that.
export async function readPatiently(file: JsonStore<Chat | null>): Promise<Chat | null> {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      return await file.read();
    } catch {
      await Bun.sleep(attempt * 50);
    }
  }
  return null;
}
