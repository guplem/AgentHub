// The hooks that keep the chats of the page in step with the server.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import {
  applyChange,
  chatListed,
  chatRemoved,
  chatUpdated,
  type ChatChange,
} from "../../../shared/chat-changes.ts";
import {
  ChatList,
  ChatSnapshot,
  UploadedFile,
  type AskAnswerBody,
  type Chat,
  type ChatSummary,
} from "../../../shared/chats.ts";
import type { Level } from "../../../shared/levels.ts";
import { readEvent, streamHello, streamReset } from "../../../shared/events.ts";
import { api, ApiRequestError } from "../../app/api.ts";
import { useEventStream } from "../../app/events.tsx";
import type { Draft } from "./drafts.ts";
import { Outbox, type OutEntry, type OutMessage } from "./outbox.ts";
import { heard, loaded, notSynced, startLoad, type Apply, type Synced } from "./synced.ts";
import { withChat } from "./view.ts";
import type { Press } from "../../app/ui/index.ts";
import { loadSeen } from "../../app/use-again.ts";

const nothing = z.undefined();

// A load that failed tries again by itself, so an old chat never stays on the screen.
const loadAgainMs = 4_000;

function useLoadAgain(failed: boolean, load: Press): void {
  useEffect(() => {
    if (!failed) return;
    const timer = setInterval(load, loadAgainMs);
    return () => {
      clearInterval(timer);
    };
  }, [failed, load]);
}

// Calls `load` at the start and at each new connection: what happened in between may be missing.
function useLoad(load: Press): void {
  useEffect(() => {
    load();
  }, [load]);
  useEventStream((envelope) => {
    if (envelope.type === streamHello.type || envelope.type === streamReset.type) load();
  });
}

type ListChange = { readonly chat: ChatSummary } | { readonly removed: string };
const applyList: Apply<ChatSummary[], ListChange> = (chats, change) =>
  "chat" in change ? withChat(chats, change.chat) : chats.filter((chat) => chat.id !== change.removed);

export interface ChatsState {
  // The chats of every agent, the newest activity first.
  readonly chats: readonly ChatSummary[] | undefined;
  readonly failed: boolean;
  readonly reload: Press;
}

export function useChatList(): ChatsState {
  const [state, setState] = useState<Synced<ChatSummary[], ListChange>>(notSynced);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const reload: Press = useCallback(() => {
    const mine = (run.current += 1);
    setState(startLoad);
    return loadSeen(
      api.get("/api/chats", ChatList).then(
        ({ chats, seq }) => {
          if (run.current !== mine) return;
          setFailed(false);
          setState((before) => loaded(before, chats, seq, applyList));
        },
        () => {
          if (run.current === mine) setFailed(true);
        },
      ),
    );
  }, []);
  useLoad(reload);
  useLoadAgain(failed, reload);
  useEventStream((envelope) => {
    const chat = readEvent(chatListed, envelope);
    const removed = readEvent(chatRemoved, envelope);
    if (chat !== null) setState((before) => heard(before, envelope.seq, { chat }, applyList));
    if (removed !== null)
      setState((before) => heard(before, envelope.seq, { removed: removed.id }, applyList));
  });
  return { chats: state.value, failed, reload };
}

export interface ChatState {
  readonly chat: Chat | undefined;
  // "gone": the server has no such chat, or no longer.
  readonly problem: "gone" | "failed" | null;
  readonly reload: Press;
}

// One chat, live. Give the component that uses it `key={id}`.
export function useChat(id: string): ChatState {
  const [state, setState] = useState<Synced<Chat, ChatChange>>(notSynced);
  const [problem, setProblem] = useState<ChatState["problem"]>(null);
  const run = useRef(0);
  const reload: Press = useCallback(() => {
    const mine = (run.current += 1);
    setState(startLoad);
    return loadSeen(
      api.get(`/api/chats/${encodeURIComponent(id)}`, ChatSnapshot).then(
        ({ chat, seq }) => {
          if (run.current !== mine) return;
          setProblem(null);
          setState((before) => loaded(before, chat, seq, applyChange));
        },
        (error: unknown) => {
          if (run.current !== mine) return;
          setProblem(error instanceof ApiRequestError && error.status === 404 ? "gone" : "failed");
        },
      ),
    );
  }, [id]);
  useLoad(reload);
  useLoadAgain(problem === "failed", reload);
  useEventStream((envelope) => {
    const update = readEvent(chatUpdated, envelope);
    if (update?.chatId === id) setState((before) => heard(before, envelope.seq, update.change, applyChange));
    if (readEvent(chatRemoved, envelope)?.id === id) {
      run.current += 1;
      setState(notSynced);
      setProblem("gone");
    }
  });
  return { chat: state.value, problem, reload };
}

function storageOrNull(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

// The server is busy or away, or the device must pair again: the message goes out later by itself.
// Any other error is an answer: the person decides.
const mayPass = new Set([401, 403, 408, 429, 502, 503, 504]);

let shared: Outbox | null = null;
function outbox(): Outbox {
  shared ??= new Outbox({
    send: ({ chatId, id, newChatFor, text, files, skill, level }: OutMessage) =>
      api.post(
        `/api/chats/${encodeURIComponent(chatId)}/messages`,
        { id, text, files, skill, level, newChatFor },
        nothing,
      ),
    isRefusal: (error) => error instanceof ApiRequestError && !mayPass.has(error.status),
    storage: storageOrNull(),
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (timer) => {
      clearTimeout(timer as ReturnType<typeof setTimeout>);
    },
  });
  return shared;
}

// Sends what a closed page left behind, and what waits, each time the computer answers again.
export function useOutboxConnection(): void {
  useEventStream((envelope) => {
    if (envelope.type === streamHello.type) outbox().retryNow();
  });
  // A short loss may leave the event stream open, so the network and the screen tell it too.
  useEffect(() => {
    const retry = (): void => {
      if (document.visibilityState === "visible") outbox().retryNow();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, []);
}

export function useOutbox(chatId: string): readonly OutEntry[] {
  const entries = useSyncExternalStore(outbox().subscribe, outbox().list);
  return entries.filter((entry) => entry.message.chatId === chatId);
}

const sendMessage = (message: OutMessage): void => {
  outbox().add(message);
};
// Sends what the box holds.
export const sendFromBox = (
  agentId: string,
  chatId: string,
  isNew: boolean,
  draft: Omit<Draft, "prepared">,
): void => {
  sendMessage({
    ...draft,
    id: crypto.randomUUID(),
    chatId,
    newChatFor: isNew ? agentId : null,
    at: Date.now(),
  });
};
export const retryMessage = (id: string): void => {
  outbox().retry(id);
};
export const dropMessages = (ids: ReadonlySet<string>): void => {
  outbox().drop(ids);
};

const at = (id: string, action: string): string => `/api/chats/${encodeURIComponent(id)}${action}`;

type Done = Promise<undefined>;

export const chatActions = {
  stop: (id: string): Done => api.post(at(id, "/stop"), {}, nothing),
  // Sends what waits, or takes one waiting message out of the chat.
  sendWaiting: (id: string): Done => api.post(at(id, "/queue"), {}, nothing),
  takeBack: (id: string, messageId: string): Done =>
    api.delete(at(id, `/queue/${encodeURIComponent(messageId)}`), nothing),
  retry: (id: string, turnId: string, level?: Level): Done =>
    api.post(at(id, "/retry"), { turnId, level }, nothing),
  answer: (id: string, askId: string, body: AskAnswerBody): Done =>
    api.post(at(id, `/asks/${encodeURIComponent(askId)}`), body, nothing),
  rename: (id: string, title: string): Done => api.patch(at(id, ""), { title }, nothing),
  remove: (id: string): Done => api.delete(at(id, ""), nothing),
  seen: (id: string, news: number): Done => api.post(at(id, "/seen"), { news }, nothing),
};

// Copies a file of the person into the agent's folder. Gives its path there. "too-big" and "failed"
// say why it did not work.
export async function attachFile(
  agentId: string,
  file: File,
): Promise<{ path: string } | "too-big" | "failed"> {
  try {
    const response = await fetch(
      `/api/agents/${encodeURIComponent(agentId)}/attachments?name=${encodeURIComponent(file.name)}`,
      { method: "POST", headers: { "content-type": "application/octet-stream" }, body: file },
    );
    if (response.status === 413) return "too-big";
    if (!response.ok) return "failed";
    return UploadedFile.parse(await response.json());
  } catch {
    return "failed";
  }
}
