import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { chatListed, chatRemoved, chatUpdated } from "../../../shared/chat-changes.ts";
import {
  AskAnswerBody,
  Chat,
  ClientId,
  maxUploadBytes,
  RenameChatBody,
  RetryBody,
  SeenBody,
  SendMessageBody,
  type ChatList,
  type ChatSnapshot,
  type FoundChats,
  type UploadedFile,
} from "../../../shared/chats.ts";
import { agentsChanged, directId } from "../../../shared/agents.ts";
import { readEvent } from "../../../shared/events.ts";
import { engineNames, type EnginePort } from "../../../shared/engine-port.ts";
import { del, get, json, patch, post, respondToError, type Route } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { agentsOf, directAgent, mustGetPlace, openDirect, samePath } from "../agents/index.ts";
import {
  approvalGate,
  defaultEngine,
  ownApprovalGate,
  recheckEngines,
  type ApprovalGate,
} from "../engines/index.ts";
import { notify } from "../remote/index.ts";
import type { ChatArchive } from "./archive.ts";
import { CopyFiles } from "./copies.ts";
import type { ChatLimits } from "./deps.ts";
import { demoChats } from "./demo.ts";
import { chatError } from "./errors.ts";
import { saveAttachment } from "./files.ts";
import { ChatManager } from "./manager.ts";
import { chatNotice } from "./notices.ts";
import { Pauses } from "./pauses.ts";

// The chats of the agents. Each chat is one file in `state/chats/`.

const limits: ChatLimits = {
  flushMs: 50,
  silenceMs: 60 * 60_000,
  askMs: 24 * 60 * 60_000,
  graceMs: 4_000,
  saveMs: 2_000,
};

interface Running {
  readonly chats: ChatManager;
  readonly copies: CopyFiles;
  readonly undo: () => void;
}
const running = new WeakMap<Services, Running>();

function chatsOf(services: Services): ChatManager {
  const found = running.get(services);
  if (found === undefined) throw new Error("The chats feature has not started.");
  return found.chats;
}

export type { ChatArchive, ChatsTarget, HeldChats } from "./archive.ts";

// The chats for a backup and a restore. Null while the chats do not run.
export function chatArchive(services: Services): ChatArchive | null {
  const found = running.get(services);
  if (found === undefined) return null;
  const { chats, copies } = found;
  return {
    copies: async (agentId) => ({
      files: await copies.of(
        (await chats.list()).chats
          .filter((chat) => chat.agentId === agentId)
          .map(({ id, state }) => ({
            id,
            path: services.paths.stateFile(`chats/${id}`),
            working: state === "working" || state === "needs-you",
          })),
      ),
      deleted: new Set((await deletedOf(services).read()).ids),
    }),
    hold: (chatsOfBackup, target) => chats.hold(chatsOfBackup, target),
  };
}

const Deleted = z.object({ ids: z.array(z.string()) });
const mostDeleted = 5_000;
// The chats that the person deleted, the newest last.
const deletedOf = (services: Services): JsonStore<z.infer<typeof Deleted>> =>
  services.store("chats.deleted", Deleted, () => ({ ids: [] }));

const waiting = new WeakMap<Services, Set<() => void>>();

// Calls `listener` once the chats run, for a feature that starts before them.
export function onChatsStart(services: Services, listener: () => void): void {
  if (running.has(services)) listener();
  else waiting.set(services, (waiting.get(services) ?? new Set()).add(listener));
}

const pauses = new WeakMap<Services, Pauses>();
function pausesOf(services: Services): Pauses {
  const found = pauses.get(services) ?? new Pauses();
  pauses.set(services, found);
  return found;
}

// Makes the next turns of the agent in this folder wait until the answer is called.
export const holdTurns = (services: Services, folder: string): (() => void) =>
  pausesOf(services).hold(folder);

// Whether a chat of this agent works now, or waits for an answer in the middle of its work.
export async function agentWorks(services: Services, agentId: string): Promise<boolean> {
  const list = await running.get(services)?.chats.list();
  return (
    list?.chats.some(
      (chat) => chat.agentId === agentId && (chat.state === "working" || chat.state === "needs-you"),
    ) ?? false
  );
}

const isFolder = (path: string): Promise<boolean> =>
  stat(path).then(
    (info) => info.isDirectory(),
    () => false,
  );

// The engine that runs an agent: its own choice, else the default, else the first one that is ready.
async function engineFor(services: Services, wanted: EnginePort["name"] | null): Promise<EnginePort | null> {
  const name = wanted ?? (await defaultEngine(services));
  if (name !== null) return services.engines.get(name);
  for (const each of engineNames) {
    const engine = services.engines.get(each);
    const status = await engine?.setup.detect().catch(() => null);
    if (engine !== null && status?.installed === true && status.loggedIn) return engine;
  }
  return null;
}

function environmentOf(services: Services): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(services.env)) if (value !== undefined) result[key] = value;
  return result;
}

const fileOf = (services: Services, id: string): JsonStore<Chat | null> =>
  services.store(`chats/${id}`, Chat.nullable(), () => null);

function createChats(services: Services, copies: CopyFiles): ChatManager {
  const folder = join(services.paths.state, "chats");
  const agents = agentsOf(services);
  const direct = directAgent(services);
  const gateOf = (id: string): ApprovalGate =>
    id === directId ? ownApprovalGate(services) : approvalGate(services);
  // A login was refused, and no turn has worked since.
  let refused = false;
  return new ChatManager({
    files: {
      ids: async () => {
        await mkdir(folder, { recursive: true });
        return (await readdir(folder))
          .filter((name) => name.endsWith(".json"))
          .map((name) => name.slice(0, -".json".length))
          .filter((id) => ClientId.safeParse(id).success);
      },
      open: (id) => copies.follow(id, fileOf(services, id)),
      remove: async (id) => {
        await copies.remove(id);
        await rm(services.paths.stateFile(`chats/${id}`), { force: true });
      },
    },
    deleted: async (id) => {
      await deletedOf(services).update(({ ids }) => ({ ids: [...ids, id].slice(-mostDeleted) }));
    },
    agents: async () => [...(await agents.list()), direct],
    sameFolder: samePath,
    folderExists: async (path) => {
      await pausesOf(services).free(path);
      if (path === direct.folder) await openDirect(services);
      return isFolder(path);
    },
    engineFor: (agent) => engineFor(services, agent.engine),
    approve: (agent, request, ask) =>
      gateOf(agent.id).answer({ id: agent.id, fullTrust: agent.trust === "full" }, request, ask),
    environment: environmentOf(services),
    publish: {
      seq: () => services.bus.seq(),
      change: (chatId, change) => {
        services.bus.publish(chatUpdated, { chatId, change });
        if (change.t !== "turn-ended") return;
        const login = change.failure?.kind === "login";
        // The pages hear of a login that ended, and of one that works again.
        if (login || (refused && change.state === "done")) void recheckEngines(services);
        if (login || change.state === "done") refused = login;
      },
      listed: (summary) => services.bus.publish(chatListed, summary),
      removed: (id) => services.bus.publish(chatRemoved, { id }),
    },
    mark: services.activity.mark,
    notify: (agent, chat, kind) => void notify(services, chatNotice(agent, chat, kind)),
    now: services.now,
    newId: () => crypto.randomUUID(),
    limits,
  });
}

// Takes the bytes of one file as the body, with its name in the address.
function uploadRoute(services: Services): Route {
  return {
    method: "POST",
    path: "/api/agents/:id/attachments",
    handle: async (request, params) => {
      try {
        const agent = await mustGetPlace(services, params["id"] ?? "");
        if (Number(request.headers.get("content-length") ?? 0) > maxUploadBytes)
          throw chatError("file-too-big");
        const content = new Uint8Array(await request.arrayBuffer());
        if (content.byteLength > maxUploadBytes) throw chatError("file-too-big");
        const name = new URL(request.url).searchParams.get("name") ?? "";
        const saved: UploadedFile = { path: await saveAttachment(agent.folder, name, content) };
        return json(saved);
      } catch (error) {
        return respondToError(error);
      }
    },
  };
}

export const feature: ServerFeature = {
  name: "chats",
  demo: async (services) => {
    for (const chat of demoChats(await agentsOf(services).list(), services.now()))
      await fileOf(services, chat.id).write(chat);
  },
  start: (services) => {
    const copies = new CopyFiles(join(services.paths.state, "chat-copies"));
    const chats = createChats(services, copies);
    const undo = services.bus.subscribe((envelope) => {
      const changed = readEvent(agentsChanged, envelope);
      if (changed !== null)
        void chats.agentsChanged([...changed.agents.map((entry) => entry.agent), directAgent(services)]);
    });
    running.set(services, { chats, copies, undo });
    for (const listener of waiting.get(services) ?? []) listener();
    waiting.delete(services);
  },
  stop: async (services) => {
    const found = running.get(services);
    found?.undo();
    await found?.chats.close();
    running.delete(services);
  },
  routes: (services) => {
    const chats = chatsOf(services);
    return [
      get("/api/chats", (): Promise<ChatList> => chats.list()),
      // What the person allowed for good in the chats with no agent.
      get("/api/chat-permissions", async () => ({
        kinds: await ownApprovalGate(services).remembered(directId),
      })),
      del("/api/chat-permissions", () => ownApprovalGate(services).forget(directId)),
      get("/api/chats/:id", ({ params }): Promise<ChatSnapshot> => chats.get(params.id)),
      // The chats of an agent that hold every word of `text`.
      get("/api/agents/:id/chats/search", async ({ params, query }): Promise<FoundChats> => ({
        ids: await chats.search(params.id, query.get("text") ?? ""),
      })),
      patch("/api/chats/:id", RenameChatBody, ({ params, body }) => chats.rename(params.id, body.title)),
      del("/api/chats/:id", ({ params }) => chats.remove(params.id)),
      post("/api/chats/:id/messages", SendMessageBody, ({ params, body }) =>
        chats.send(ClientId.parse(params.id), body),
      ),
      post("/api/chats/:id/stop", z.unknown(), ({ params }) => chats.stop(params.id)),
      // What waits after a stop goes out now, or one message comes back to the person.
      post("/api/chats/:id/queue", z.unknown(), ({ params }) => chats.sendWaiting(params.id)),
      del("/api/chats/:id/queue/:message", ({ params }) => chats.takeBack(params.id, params.message)),
      post("/api/chats/:id/retry", RetryBody, ({ params, body }) =>
        chats.retry(params.id, body.turnId, body.level),
      ),
      post("/api/chats/:id/asks/:askId", AskAnswerBody, ({ params, body }) =>
        chats.answer(params.id, params.askId, body),
      ),
      post("/api/chats/:id/seen", SeenBody, ({ params, body }) => chats.seen(params.id, body.news)),
      uploadRoute(services),
    ];
  },
};
