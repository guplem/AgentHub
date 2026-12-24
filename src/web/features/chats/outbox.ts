// The messages that the page sent, until the chat shows them. On a bad connection a message stays,
// and goes out again with the same id; the server runs an id once. Adapted from Eva's outbox
// (`guplem/eva`, `src/frontends/web/client/outbox.ts`). The messages of one chat go in order.
import { z } from "zod";
import { ChatSkill } from "../../../shared/chats.ts";
import { Level } from "../../../shared/levels.ts";

export const OutMessage = z.object({
  id: z.string(),
  chatId: z.string(),
  // Set on the first message of a new chat.
  newChatFor: z.string().nullable(),
  text: z.string(),
  files: z.array(z.string()),
  skill: ChatSkill.nullable(),
  level: Level.optional(),
  at: z.number(),
});
export type OutMessage = z.infer<typeof OutMessage>;

// "sending": on its way, or behind an earlier message. "waiting": the computer did not answer, and it
// goes out again by itself. "refused": the server said no. "sent": the server has it.
export type OutState = "sending" | "waiting" | "refused" | "sent";

export interface OutEntry {
  readonly message: OutMessage;
  readonly state: OutState;
}

export type OutStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export interface OutboxPlace {
  // Rejects when the message did not arrive.
  readonly send: (message: OutMessage) => Promise<void>;
  // True when the server got the message and will never take it.
  readonly isRefusal: (error: unknown) => boolean;
  readonly storage: OutStorage | null;
  readonly setTimer: (run: () => void, ms: number) => unknown;
  readonly clearTimer: (timer: unknown) => void;
}

export const retryWaitsMs: readonly number[] = [2_000, 5_000, 15_000, 30_000];
const prefix = "agenthub.outbox.";

// The messages that a page kept before it closed. Each has its own key, so two tabs never write
// over each other.
function kept(storage: OutStorage | null): OutMessage[] {
  if (storage === null) return [];
  const found: OutMessage[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix) !== true) continue;
      const parsed = OutMessage.safeParse(JSON.parse(storage.getItem(key) ?? "null"));
      if (parsed.success) found.push(parsed.data);
    }
  } catch {
    // The browser gives no storage, or holds something else there.
  }
  return found.sort((a, b) => a.at - b.at);
}

export class Outbox {
  private entries: readonly OutEntry[];
  private readonly listeners = new Set<() => void>();
  private readonly busy = new Set<string>();
  private readonly timers = new Map<string, unknown>();
  private readonly tries = new Map<string, number>();

  constructor(private readonly place: OutboxPlace) {
    this.entries = kept(place.storage).map((message) => ({ message, state: "waiting" }));
  }

  // The same list until something changes, as React wants it.
  list = (): readonly OutEntry[] => this.entries;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  add(message: OutMessage): void {
    try {
      this.place.storage?.setItem(prefix + message.id, JSON.stringify(message));
    } catch {
      // It still goes out; only a reload before that would lose it.
    }
    this.change([...this.entries, { message, state: "sending" }]);
    void this.pump(message.chatId);
  }

  // The connection is back, or the person asks: every message that waits goes out now.
  retryNow(): void {
    for (const chatId of new Set(this.entries.map((entry) => entry.message.chatId))) {
      this.place.clearTimer(this.timers.get(chatId));
      this.timers.delete(chatId);
      void this.pump(chatId);
    }
  }

  // The person tries a refused message again.
  retry(id: string): void {
    const entry = this.entries.find((each) => each.message.id === id);
    if (entry === undefined) return;
    this.setState(id, "sending");
    void this.pump(entry.message.chatId);
  }

  // Forgets messages: the chat shows them, or the person threw them away.
  drop(ids: ReadonlySet<string>): void {
    if (!this.entries.some((entry) => ids.has(entry.message.id))) return;
    for (const id of ids) this.unkeep(id);
    this.change(this.entries.filter((entry) => !ids.has(entry.message.id)));
  }

  private async pump(chatId: string): Promise<void> {
    if (this.busy.has(chatId)) return;
    this.busy.add(chatId);
    try {
      for (;;) {
        const next = this.entries.find(
          (entry) => entry.message.chatId === chatId && entry.state !== "sent" && entry.state !== "refused",
        );
        if (next === undefined) return;
        const { message } = next;
        try {
          await this.place.send(message);
          this.tries.delete(chatId);
          this.unkeep(message.id);
          this.setState(message.id, "sent");
        } catch (error) {
          if (this.place.isRefusal(error)) {
            this.setState(message.id, "refused");
            continue;
          }
          this.setState(message.id, "waiting");
          const tries = this.tries.get(chatId) ?? 0;
          this.tries.set(chatId, tries + 1);
          this.place.clearTimer(this.timers.get(chatId));
          this.timers.set(
            chatId,
            this.place.setTimer(
              () => void this.pump(chatId),
              retryWaitsMs[tries] ?? retryWaitsMs.at(-1) ?? 0,
            ),
          );
          return;
        }
      }
    } finally {
      this.busy.delete(chatId);
    }
  }

  private unkeep(id: string): void {
    try {
      this.place.storage?.removeItem(prefix + id);
    } catch {
      // Nothing was kept.
    }
  }

  private setState(id: string, state: OutState): void {
    this.change(this.entries.map((entry) => (entry.message.id === id ? { ...entry, state } : entry)));
  }

  private change(entries: readonly OutEntry[]): void {
    this.entries = entries;
    for (const listener of this.listeners) listener();
  }
}
