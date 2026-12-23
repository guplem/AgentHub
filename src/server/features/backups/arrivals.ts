// Brings the chats of an agent that another computer left in a cloud folder. It does so for every
// agent that is new here, however it was added, and for a while, because the cloud program can still
// be downloading them. Each chat comes once, so one that the person deletes here stays away.
import { readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import { chatsFolder } from "../../../shared/backups.ts";
import { Chat } from "../../../shared/chats.ts";
import type { Services } from "../../services.ts";
import { agentsOf, samePath } from "../agents/index.ts";
import { chatArchive, type ChatArchive } from "../chats/index.ts";
import { arrivedStore } from "./arrived.ts";
import { jsonOf, readChats } from "./chats.ts";
import { realOrGiven } from "./guard.ts";
import type { BackupManager } from "./manager.ts";
import { foldersIn, residentsIn, type FoundResident } from "./residents.ts";
import { fullPath, within } from "./scan.ts";
import type { Turns } from "./turns.ts";
import { inTime } from "../../platform/in-time.ts";

const forMs = 7 * 24 * 60 * 60_000;
// A turn that has run for this long on another computer does not end any more.
const deadTurnMs = 24 * 60 * 60_000;

// What the places in and around a cloud folder know. The person may have kept them at its top, in one
// of its folders, or beside the agent.
export async function recordsAround(
  root: string | null,
  folders: readonly string[],
): Promise<FoundResident[]> {
  const places = new Set(folders);
  if (root !== null) {
    places.add(root);
    for (const start of folders)
      for (let at = start; within(root, at) && !samePath(root, at); at = dirname(at)) places.add(at);
    for (const inside of await inTime(foldersIn(root), [])) places.add(inside);
  }
  const found = (await Promise.all([...places].map((place) => inTime(residentsIn(place), [])))).flat();
  return found.sort((a, b) => a.at - b.at);
}

const isStartOf = (short: Chat, long: Chat): boolean =>
  short.turns.every((turn, index) => long.turns[index]?.id === turn.id);

// The same for the same two chats, so a second look finds what the first one brought.
const otherId = (id: string, record: string): string =>
  new Bun.CryptoHasher("sha256").update(`${record}\0${id}`).digest("hex").slice(0, 32);

interface Found {
  readonly record: string;
  readonly chat: Chat;
}

const keyOf = ({ record, chat }: Found): string => `${record}/${chat.id}`;

interface Sorted {
  // The chats to add, each with the id that it gets here.
  readonly news: readonly Chat[];
  // The id here of each found chat, or of the one that holds it already.
  readonly shown: ReadonlyMap<string, string>;
}

// Two computers can have gone on in one chat. The longer one holds the other, unless both got
// something new: then both stay, and the later one gets another id. `here` has the chats of the agent
// on this computer, which stay as they are.
export function withoutTwins(found: readonly Found[], here: ReadonlyMap<string, Chat> = new Map()): Sorted {
  const news = new Map<string, Chat>();
  const shown = new Map<string, string>();
  for (const each of [...found].sort((a, b) => b.chat.turns.length - a.chat.turns.length)) {
    let id = each.chat.id;
    for (;;) {
      const there = here.get(id) ?? news.get(id);
      if (there === undefined) news.set(id, { ...each.chat, id });
      if (there === undefined || isStartOf(each.chat, there)) break;
      id = otherId(id, each.record);
    }
    shown.set(keyOf(each), id);
  }
  return { news: [...news.values()], shown };
}

interface Waiting {
  readonly found: readonly Found[];
  // How many chats cannot be read yet, or are in the middle of a turn.
  readonly later: number;
}

const nothing: Waiting = { found: [], later: 0 };

export class ChatArrivals {
  readonly #services: Services;
  readonly #manager: BackupManager;
  readonly #turns: Turns;
  // The look that has not started yet. Everybody who asks meanwhile shares it.
  #next: Promise<number> | null = null;
  #ended = false;

  constructor(services: Services, manager: BackupManager, turns: Turns) {
    this.#services = services;
    this.#manager = manager;
    this.#turns = turns;
  }

  // Brings what is there now for the agents that are new here. Gives how many chats come later.
  bring(): Promise<number> {
    this.#next ??= this.#turns.run(() => {
      this.#next = null;
      return this.#bringNow();
    });
    return this.#next;
  }

  stop(): void {
    this.#ended = true;
  }

  async #bringNow(): Promise<number> {
    const now = this.#services.now().getTime();
    const fresh = (await agentsOf(this.#services).list()).filter(
      (agent) => now - Date.parse(agent.createdAt) < forMs,
    );
    let later = 0;
    for (const agent of fresh) if (!this.#ended) later += await this.#bringTo(agent).catch(() => 0);
    return later;
  }

  async #bringTo(agent: Agent): Promise<number> {
    // The chats may start after the backups. The next look brings them.
    const archive = chatArchive(this.#services);
    if (archive === null) return 0;
    const folder = await inTime(realOrGiven(agent.folder), resolve(agent.folder));
    const { root } = await this.#manager.guard.spotAt(folder);
    const records = await recordsAround(root, [...this.#manager.placePaths, dirname(folder)]);
    const same = records.filter((each) => samePath(each.folder, folder));
    const others = same.filter((each) => each.id !== agent.id);
    if (others.length === 0) return 0;
    const store = arrivedStore(this.#services);
    const came = (await store.read())[agent.id] ?? {};
    const copies = await archive.copies(agent.id);
    // Also what the person deleted on another computer.
    const deleted = new Set([...copies.deleted, ...same.flatMap((each) => each.deleted)]);
    const reads = await Promise.all(
      others.map((record) =>
        inTime(
          this.#read(record, (id) => {
            const key = `${record.id}/${id}`;
            return deleted.has(id) || deleted.has(key) || key in came;
          }).catch(() => nothing),
          nothing,
        ),
      ),
    );
    const found = reads.flatMap((each) => each.found);
    const later = reads.reduce((sum, each) => sum + each.later, 0);
    if (found.length === 0 || this.#ended) return later;
    const { news, shown } = withoutTwins(found, await chatsHere(copies, found));
    const held = await archive.hold(news, { agentId: agent.id, folder: agent.folder });
    await held.show(agent);
    await store.update((all) => ({ ...all, [agent.id]: { ...came, ...Object.fromEntries(shown) } }));
    return later;
  }

  async #read(record: FoundResident, skip: (id: string) => boolean): Promise<Waiting> {
    const { chats, unread } = await readChats(record.chats, skip);
    const found: Found[] = [];
    let later = unread.length;
    for (const chat of chats) {
      // The answer is still to come on the other computer.
      if (chat.turns.at(-1)?.state === "running") {
        const file = await stat(fullPath(join(record.chats, chatsFolder, `${chat.id}.json`)));
        if (this.#services.now().getTime() - file.mtimeMs < deadTurnMs) {
          later += 1;
          continue;
        }
      }
      found.push({ record: record.id, chat });
    }
    return { found, later };
  }
}

// The chats of the agent on this computer that a found one may continue.
async function chatsHere(
  copies: Awaited<ReturnType<ChatArchive["copies"]>>,
  found: readonly Found[],
): Promise<Map<string, Chat>> {
  const here = new Map<string, Chat>();
  const ids = found.flatMap(({ record, chat }) => [chat.id, otherId(chat.id, record)]);
  for (const id of new Set(ids)) {
    const path = copies.files.get(id);
    if (path === undefined) continue;
    const chat = Chat.safeParse(jsonOf(await readFile(fullPath(path), "utf8")));
    if (chat.success) here.set(id, chat.data);
  }
  return here;
}
