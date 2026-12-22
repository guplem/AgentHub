// Brings the chats of an agent that another computer left in a cloud folder. It does so for every
// agent that is new here, however it was added, and for a while, because the cloud program can still
// be downloading them. Each chat comes once, so one that the person deletes here stays away.
import { dirname } from "node:path";
import { z } from "zod";
import type { Agent } from "../../../shared/agents.ts";
import type { Chat } from "../../../shared/chats.ts";
import type { Services } from "../../services.ts";
import { agentsOf, samePath } from "../agents/index.ts";
import { chatArchive } from "../chats/index.ts";
import { readChats } from "./chats.ts";
import { realOrGiven } from "./guard.ts";
import type { BackupManager } from "./manager.ts";
import { foldersIn, residentsIn, type FoundResident } from "./residents.ts";
import { within } from "./scan.ts";

const forMs = 7 * 24 * 60 * 60_000;

// By agent id: the chats that came, each as "<id in the record>/<chat id>".
const Arrived = z.record(z.string(), z.array(z.string()));
type Arrived = z.infer<typeof Arrived>;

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
    for (const inside of await foldersIn(root)) places.add(inside);
  }
  const found = (await Promise.all([...places].map(residentsIn))).flat();
  return found.sort((a, b) => a.at - b.at);
}

const isStartOf = (short: Chat, long: Chat): boolean =>
  short.turns.every((turn, index) => long.turns[index]?.id === turn.id);

// The same for the same two chats, so a second look finds what the first one brought.
const otherId = (chat: Chat, record: string): string =>
  new Bun.CryptoHasher("sha256").update(`${record}\0${chat.id}`).digest("hex").slice(0, 32);

interface Found {
  readonly record: string;
  readonly chat: Chat;
}

// Two computers can have gone on in one chat. The longer one holds the other, unless both got
// something new: then both stay.
export function withoutTwins(found: readonly Found[]): Chat[] {
  const kept: Found[] = [];
  for (const next of [...found].sort((a, b) => b.chat.turns.length - a.chat.turns.length)) {
    const same = kept.filter((each) => each.chat.id === next.chat.id);
    if (!same.some((each) => isStartOf(next.chat, each.chat))) kept.push(next);
  }
  const used = new Set<string>();
  return kept.map(({ record, chat }) => {
    const first = !used.has(chat.id);
    used.add(chat.id);
    return first ? chat : { ...chat, id: otherId(chat, record) };
  });
}

export class ChatArrivals {
  readonly #services: Services;
  readonly #manager: BackupManager;
  readonly #store;
  #last: Promise<unknown> = Promise.resolve();

  constructor(services: Services, manager: BackupManager) {
    this.#services = services;
    this.#manager = manager;
    this.#store = services.store("backups.arrived", Arrived, (): Arrived => ({}));
  }

  // Brings what is there now for the agents that are new here. Gives how many chats cannot be read yet.
  bring(): Promise<number> {
    const next = this.#last.then(() => this.#bringNow());
    this.#last = next.catch(() => undefined);
    return next;
  }

  async stop(): Promise<void> {
    await this.#last;
  }

  async #bringNow(): Promise<number> {
    const now = this.#services.now().getTime();
    const fresh = (await agentsOf(this.#services).list()).filter(
      (agent) => now - Date.parse(agent.createdAt) < forMs,
    );
    let waiting = 0;
    for (const agent of fresh) waiting += await this.#bringTo(agent).catch(() => 0);
    return waiting;
  }

  async #bringTo(agent: Agent): Promise<number> {
    // The chats may start after the backups. The next look brings them.
    const archive = chatArchive(this.#services);
    if (archive === null) return 0;
    const folder = await realOrGiven(agent.folder);
    const { root } = await this.#manager.guard.spotAt(folder);
    const records = await recordsAround(root, [...this.#manager.placePaths, dirname(folder)]);
    const mine = records.filter((each) => each.id !== agent.id && samePath(each.folder, folder));
    if (mine.length === 0) return 0;
    const came = new Set((await this.#store.read())[agent.id]);
    const { deleted } = await archive.copies(agent.id);
    const found: (Found & { readonly key: string })[] = [];
    let waiting = 0;
    for (const { id: record, chats: copy } of mine) {
      const read = await readChats(copy).catch(() => null);
      waiting += read?.unread.length ?? 0;
      for (const chat of read?.chats ?? []) {
        const key = `${record}/${chat.id}`;
        if (!came.has(key) && !deleted.has(chat.id)) found.push({ record, chat, key });
      }
    }
    if (found.length === 0) return waiting;
    const held = await archive.hold(withoutTwins(found), { agentId: agent.id, folder: agent.folder });
    await held.show(agent);
    await this.#store.update((all) => ({
      ...all,
      [agent.id]: [...came, ...found.map(({ key }) => key)],
    }));
    return waiting;
  }
}
