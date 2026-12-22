import { useEffect, useState } from "react";
import { FoundChats, type ChatSummary } from "../../../shared/chats.ts";
import { api } from "../../app/api.ts";

// With fewer chats the list says it all, and a search would only be in the way.
export const manyChats = 9;
const restMs = 250;

const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// True when the name of a chat holds every word. The page knows the names, so these show at once.
export const nameSays = (title: string, words: string): boolean =>
  plain(words)
    .split(/\s+/)
    .every((word) => plain(title).includes(word));

export interface Found {
  readonly has: (chat: ChatSummary) => boolean;
  readonly busy: boolean;
  readonly failed: boolean;
}

// The chats of an agent that hold the words, by their name at once and by what was said in them once
// the server answers.
export function useFound(agentId: string, words: string): Found {
  const [answer, setAnswer] = useState<{ words: string; ids: ReadonlySet<string> | null } | null>(null);
  useEffect(() => {
    if (words.trim() === "") return;
    let current = true;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ text: words }).toString();
      api.get(`/api/agents/${encodeURIComponent(agentId)}/chats/search?${query}`, FoundChats).then(
        ({ ids }) => {
          if (current) setAnswer({ words, ids: new Set(ids) });
        },
        () => {
          if (current) setAnswer({ words, ids: null });
        },
      );
    }, restMs);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [agentId, words]);
  const mine = answer?.words === words ? answer : null;
  return {
    has: (chat) => nameSays(chat.title, words) || mine?.ids?.has(chat.id) === true,
    busy: mine === null,
    failed: mine?.ids === null,
  };
}
