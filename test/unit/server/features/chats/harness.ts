// A chat manager with an engine that each test drives by hand, and files that live in a temporary folder.
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatDeps, NewsKind } from "../../../../../src/server/features/chats/deps.ts";
import { ChatManager } from "../../../../../src/server/features/chats/manager.ts";
import { jsonStore } from "../../../../../src/server/state/store.ts";
import type { Agent } from "../../../../../src/shared/agents.ts";
import { applyChange, type ChatChange } from "../../../../../src/shared/chat-changes.ts";
import { Chat, SendMessageBody, type ChatSummary } from "../../../../../src/shared/chats.ts";
import type { EngineEvent } from "../../../../../src/shared/engine-events.ts";
import type { EnginePort, TurnRequest } from "../../../../../src/shared/engine-port.ts";

export async function until(check: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (await check()) return;
    await Bun.sleep(5);
  }
  throw new Error("timed out");
}

// One turn that the engine runs now. The test sends its events and ends it.
export interface EngineTurn {
  readonly request: TurnRequest;
  readonly send: (event: EngineEvent) => void;
  readonly finish: (text?: string) => void;
}

export function handEngine(name: EnginePort["name"] = "claude-code"): EnginePort & { turns: EngineTurn[] } {
  const turns: EngineTurn[] = [];
  return {
    name,
    turns,
    setup: undefined as unknown as EnginePort["setup"],
    async *runTurn(request) {
      const waiting: EngineEvent[] = [];
      let wake = (): void => undefined;
      const send = (event: EngineEvent): void => {
        waiting.push(event);
        wake();
      };
      const session =
        request.history.kind === "continue"
          ? request.history.engineSessionId
          : `${name}-${String(turns.length)}`;
      turns.push({
        request,
        send,
        finish: (text = "Done.") => {
          send({ kind: "session_started", engineSessionId: session });
          send({ kind: "text", text, messageId: "m" });
          send({ kind: "turn_finished", engineSessionId: session, usage: null });
        },
      });
      for (;;) {
        const next = waiting.shift();
        if (next !== undefined) yield next;
        else
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
      }
    },
  };
}

export interface Harness {
  readonly chats: ChatManager;
  readonly files: ChatDeps["files"];
  readonly home: string;
  readonly agent: Agent;
  readonly engine: ReturnType<typeof handEngine>;
  readonly changes: { chatId: string; change: ChatChange }[];
  readonly listed: ChatSummary[];
  readonly removed: string[];
  readonly notices: { kind: NewsKind; title: string }[];
  readonly marks: { working: number; needs_you: number };
  readonly send: (chat: string, id: string, text: string, isNew?: boolean) => Promise<void>;
  readonly chat: (id: string) => Promise<Chat>;
  // Runs again on the same files, as after a restart.
  readonly again: (deps?: Partial<ChatDeps>) => Harness;
  readonly cleanUp: () => Promise<void>;
}

export const chatA = "chat-aaaa";
export const chatB = "chat-bbbb";

function build(home: string, over: Partial<ChatDeps>): Harness {
  const agent: Agent = {
    id: "agent-1",
    name: "Class helper",
    folder: join(home, "agent"),
    color: "blue",
    icon: "bot",
    engine: "claude-code",
    trust: "ask",
    backup: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const engine = handEngine();
  const changes: Harness["changes"] = [];
  const listed: ChatSummary[] = [];
  const removed: string[] = [];
  const notices: Harness["notices"] = [];
  const marks = { working: 0, needs_you: 0 };
  let clock = Date.parse("2026-01-01T10:00:00.000Z");
  const file = (id: string): string => join(home, "chats", `${id}.json`);
  const files: ChatDeps["files"] = {
    ids: async () => {
      await mkdir(join(home, "chats"), { recursive: true });
      return (await readdir(join(home, "chats"))).map((name) => name.replace(/\.json$/, ""));
    },
    open: (id) => jsonStore(file(id), Chat.nullable(), () => null),
    remove: (id) => rm(file(id), { force: true }),
  };
  const chats = new ChatManager({
    files,
    deleted: () => Promise.resolve(),
    agents: () => Promise.resolve([agent]),
    sameFolder: (a, b) => a === b,
    folderExists: () => Promise.resolve(true),
    engineFor: () => Promise.resolve(engine),
    approve: async (_agent, request, ask) => (await ask(request)).answer,
    environment: {},
    publish: {
      seq: () => changes.length,
      change: (chatId, change) => changes.push({ chatId, change }),
      listed: (summary) => listed.push(summary),
      removed: (id) => removed.push(id),
    },
    mark: (kind) => {
      marks[kind] += 1;
      return () => {
        marks[kind] -= 1;
      };
    },
    notify: (_agent, chat, kind) => notices.push({ kind, title: chat.title }),
    now: () => new Date((clock += 1000)),
    newId: () => crypto.randomUUID(),
    limits: { flushMs: 0, silenceMs: 60_000, askMs: 60_000, graceMs: 20, saveMs: 5 },
    ...over,
  });
  return {
    chats,
    files,
    home,
    agent,
    engine,
    changes,
    listed,
    removed,
    notices,
    marks,
    send: (chat, id, text, isNew = false) =>
      chats.send(chat, SendMessageBody.parse({ id, text, ...(isNew ? { newChatFor: agent.id } : {}) })),
    chat: async (id) => (await chats.get(id)).chat,
    again: (deps = {}) => build(home, { ...over, ...deps }),
    cleanUp: async () => {
      await chats.close();
      await rm(home, { recursive: true, force: true });
    },
  };
}

export async function harness(over: Partial<ChatDeps> = {}): Promise<Harness> {
  const home = await mkdtemp(join(tmpdir(), "agenthub-chats-"));
  await mkdir(join(home, "agent"), { recursive: true });
  return build(home, over);
}

// What a page shows after it applied every change it heard, on top of the chat it loaded.
export function pageCopy(start: Chat, changes: readonly ChatChange[]): Chat {
  return changes.reduce(applyChange, start);
}
