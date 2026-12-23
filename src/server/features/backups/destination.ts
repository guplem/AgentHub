import type { Agent } from "../../../shared/agents.ts";
import type { SkippedFile } from "../../../shared/backups.ts";
import type { ChatArchive } from "../chats/index.ts";
import { isRefusedByMac } from "../../platform/mac-facts.ts";
import { withChats } from "./chats.ts";
import { copyChats, hasResident, scanChats } from "./residents.ts";
import { copyLive, dayOf, dropOldDays, keepHistory, openPlace, ownFolder, rootOf } from "./place.ts";
import { AgentFailure, PlaceFailure } from "./problems.ts";
import { fingerprint, realOf, scanFolder, within, type Scan } from "./scan.ts";

export interface CopyJob {
  readonly agent: Agent;
  readonly signal: AbortSignal;
  readonly onProgress: (done: number, total: number) => void;
  // Called when the live copy is whole and current, before slower work such as the daily copy.
  // `again` asks for one more pass soon, such as for an old file that another program held.
  readonly onCurrent: (skipped: readonly SkippedFile[], again?: boolean) => void;
}

// Something that keeps copies of agents: a folder now, and GitHub.
export interface Destination {
  readonly id: string;
  // Throws a PlaceFailure when the place takes no copies now.
  readonly check: () => Promise<void>;
  // Brings the copy of one agent in step. Throws a PlaceFailure or an AgentFailure.
  readonly copy: (job: CopyJob) => Promise<void>;
  // Forgets what it knows about earlier copies, so the next copy compares everything.
  readonly forget: () => void;
}

export interface FolderDestinationOptions {
  readonly id: string;
  readonly path: string;
  readonly now: () => Date;
  readonly historyDays: () => number;
  // True once this place has held a copy.
  readonly hadCopies: () => boolean;
  // Folders that never go to a backup, such as Agent Hub's own data.
  readonly exclude: () => readonly string[];
  // True for an agent whose files are in the same cloud as this place already, so only its chats go here.
  readonly chatsOnly: (agentId: string) => boolean;
  // The chats of an agent that came from other computers, with their ids here.
  readonly came: (agentId: string) => Promise<Readonly<Record<string, string>>>;
  // The chats of the agents, asked at each copy. Null while they do not run.
  readonly chats: () => ChatArchive | null;
}

// Copying a slow or lost network folder can hang for long. After this time it counts as away.
const answerMs = 15_000;

async function inTime<T>(work: Promise<T>, late: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(late());
    }, answerMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function readAgent(agent: Agent, exclude: readonly string[]): Promise<Scan> {
  try {
    return await scanFolder(agent.folder, exclude);
  } catch (error) {
    throw new AgentFailure(isRefusedByMac(error) ? "not-allowed" : "missing");
  }
}

// What a copy says about its agent, beside the files.
export const aboutOf = (agent: Agent): string =>
  [agent.name, agent.color, agent.icon, agent.engine ?? ""].join("\0");

// An agent with no folder, or an empty one, keeps its copies: a disk that is not connected must
// never look like an agent that the person emptied.
export function folderDestination(options: FolderDestinationOptions): Destination {
  // What each agent looked like at its last whole copy, and the day of its last daily copy.
  const done = new Map<string, string>();
  // The day whose daily copy failed, by agent. It is not tried again on that day.
  const noDaily = new Map<string, string>();
  const root = rootOf(options.path);

  return {
    id: options.id,
    check: async () => {
      try {
        await inTime(openPlace(options.path, options.hadCopies()), () => new PlaceFailure("offline"));
      } catch (error) {
        // What comes back may be another disk.
        done.clear();
        throw error;
      }
    },
    forget: () => {
      done.clear();
    },
    copy: async ({ agent, signal, onProgress, onCurrent }) => {
      const real = await realOf(agent.folder).catch(() => {
        throw new AgentFailure("missing");
      });
      if (options.chatsOnly(agent.id)) {
        const scan = await scanChats(options.chats(), agent.id);
        // A chat can also be deleted before it ever came here, and the record tells that too.
        const deleted = [...(scan.dropped ?? [])].sort().join("\0");
        const mark = `chats\0${deleted}\0${fingerprint(scan)}\0${aboutOf(agent)}\0${real}`;
        if (done.get(agent.id) === mark && (await hasResident(options.path, agent.id, scan))) {
          onCurrent([]);
          return;
        }
        done.delete(agent.id);
        const place = await realOf(options.path).catch(() => options.path);
        const skipped = await copyChats(options.path, agent, {
          real: { agent: real, place },
          scan,
          signal,
          came: await options.came(agent.id),
        });
        onCurrent(skipped);
        if (skipped.length === 0) done.set(agent.id, mark);
        return;
      }
      const realRoot = await realOf(root).catch(() => root);
      if (within(realRoot, real) || within(real, realRoot)) throw new AgentFailure("inside-place");
      const read = await readAgent(agent, options.exclude());
      const own = await ownFolder(options.path, agent.id);
      if (read.files.size === 0) {
        if (own !== null) throw new AgentFailure("empty");
        // A new agent with nothing in it yet.
        onCurrent([]);
        return;
      }
      const scan = await withChats(read, options.chats(), agent.id);
      const now = options.now();
      const mark = `${fingerprint(scan)}\0${aboutOf(agent)}\0${dayOf(now)}\0${String(options.historyDays())}`;
      if (own !== null && done.get(agent.id) === mark) {
        onCurrent([]);
        return;
      }
      done.delete(agent.id);
      if (own !== null) await dropOldDays(options.path, own, now, options.historyDays());
      const result = await copyLive(options.path, agent, scan, now, { signal, onProgress });
      onCurrent(result.skipped, result.held > 0);
      const today = dayOf(now);
      if (noDaily.get(agent.id) !== today) {
        const made = await keepHistory(options.path, result.folder, now, signal);
        if (!made) noDaily.set(agent.id, today);
      }
      // With an old file still there, the next pass must look again.
      if (result.skipped.length === 0 && result.held === 0) done.set(agent.id, mark);
    },
  };
}
