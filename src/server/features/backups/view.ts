import type { Agent } from "../../../shared/agents.ts";
import type {
  BackupAgent,
  BackupPlace,
  BackupState,
  BackupsView,
  PlaceProblem,
  SkippedFile,
} from "../../../shared/backups.ts";
import type { AgentsHome, Protection, SyncProgram } from "../../../shared/protection.ts";
import type { Role } from "./protection.ts";
import type { AgentResult, CopyingNow } from "./worker.ts";

export interface PlaceFacts {
  readonly id: string;
  readonly kind: BackupPlace["kind"];
  readonly path: string;
  readonly link: string | null;
  readonly problem: PlaceProblem | null;
  readonly copying: CopyingNow | null;
  readonly waiting: boolean;
  readonly trying: boolean;
  // When each agent last had a current copy here.
  readonly copies: Readonly<Record<string, string>>;
  // When each agent last had only its chats here.
  readonly chats: Readonly<Record<string, string>>;
  readonly results: ReadonlyMap<string, AgentResult>;
  readonly online: SyncProgram | null;
  // What it takes of each agent.
  readonly role: (agentId: string) => Role;
  // True when a broken disk of the agent does not take this place along.
  readonly elsewhere: (agentId: string) => boolean;
}

export interface BackupFacts {
  readonly enabled: boolean;
  readonly historyDays: number;
  readonly agents: readonly Agent[];
  readonly halfRestored: string | null;
  readonly places: readonly PlaceFacts[];
  readonly now: Date;
  readonly protection: (agentId: string) => Protection;
  readonly home: AgentsHome;
}

// A disk that is away is normal for a while. After this long, the person should connect it.
const awayLimitMs = 7 * 24 * 60 * 60 * 1000;
const shownSkipped = 10;

const newest = (times: readonly (string | undefined)[]): string | null =>
  times
    .filter((time) => time !== undefined)
    .sort()
    .at(-1) ?? null;

function agentView(
  agent: Agent,
  places: readonly PlaceFacts[],
  protection: Protection,
  halfRestored: boolean,
): BackupAgent {
  // A place that takes only the chats says nothing about the agent's files.
  const whole = places.filter((place) => place.role(agent.id) === "whole");
  const timed = whole.filter((place) => {
    // The page says "on this computer" for an agent that is online.
    if (protection.by === "online") return place.kind === "computer";
    // A newer copy on the agent's own disk must not hide that the better one is old.
    return protection.by !== "copied" || place.elsewhere(agent.id);
  });
  const results = whole.map((place) => place.results.get(agent.id)).filter((result) => result !== undefined);
  const problems = results.map((result) => result.problem).filter((problem) => problem !== null);
  // A file counts only when no place has it. A place on the agent's own disk does not count beside a
  // better one, unless a cloud program keeps the file online anyway.
  const away = whole.filter(
    (place) => place.elsewhere(agent.id) && place.results.get(agent.id)?.problem === null,
  );
  const copied = (away.length > 0 && protection.by !== "online" ? away : whole)
    .map((place) => place.results.get(agent.id))
    .filter((result) => result?.problem === null);
  const skipped = new Map<string, SkippedFile>();
  for (const file of copied[0]?.skipped ?? []) {
    const everywhere = copied.every(
      (result) => result?.skipped.some((other) => other.path === file.path) === true,
    );
    if (everywhere) skipped.set(file.path, file);
  }
  return {
    id: agent.id,
    name: agent.name,
    color: agent.color,
    icon: agent.icon,
    backup: agent.backup,
    lastCopyAt: newest(timed.map((place) => place.copies[agent.id])),
    problem: halfRestored
      ? "half-restored"
      : agent.backup
        ? (problems.find((problem) => problem !== "own-copy") ?? null)
        : null,
    ownCopy: agent.backup && (problems.includes("own-copy") || protection.by === "own-copy"),
    protection,
    skipped: agent.backup ? [...skipped.values()].slice(0, shownSkipped) : [],
  };
}

// Right after a start nobody looked yet, so the copy may lack something.
const holdsAll = (result: AgentResult | undefined): boolean =>
  result?.problem === null && result.skipped.length === 0;

// True when a place needs the person. A disk that is away only does after some days.
function needsPerson(place: Pick<BackupPlace, "problem" | "lastCopyAt" | "lastChatsAt">, now: Date): boolean {
  if (place.problem === null) return false;
  if (place.problem !== "offline" && place.problem !== "slow") return true;
  const last = newest([place.lastCopyAt ?? undefined, place.lastChatsAt ?? undefined]);
  return last === null || now.getTime() - Date.parse(last) > awayLimitMs;
}

function stateOf(
  facts: BackupFacts,
  places: readonly BackupPlace[],
  agents: readonly BackupAgent[],
): BackupState {
  if (!facts.enabled) return "off";
  const wanted = agents.filter((agent) => agent.backup);
  const by = new Set(wanted.map((agent) => agent.protection.by));
  // An agent that is online already needs no place.
  if (places.length === 0 && (wanted.length === 0 || (by.size === 1 && by.has("none")))) return "no-place";
  if (wanted.length === 0) return "nothing";
  if (places.some((place) => place.needsPerson)) return "problem";
  if (wanted.some((agent) => agent.problem !== null)) return "problem";
  // A file that is open now comes by itself. One that no place takes needs the person.
  const stuck = (file: SkippedFile): boolean => file.reason === "name" || file.reason === "too-big";
  if (wanted.some((agent) => agent.skipped.some(stuck))) return "problem";
  if (by.has("none")) return "part";
  if (places.some((place) => place.problem === null && place.waiting)) return "copying";
  if (places.some((place) => place.problem !== null)) return "offline";
  if (wanted.some((agent) => agent.lastCopyAt === null && !agent.ownCopy)) return "copying";
  if (by.has("same-disk")) return "same-disk";
  return "safe";
}

// What the page shows, from what the workers know.
export function backupsView(facts: BackupFacts): BackupsView {
  const ids = new Set(facts.agents.filter((agent) => agent.backup).map((agent) => agent.id));
  const wanted = [...ids];
  // The daily copies here stay in sight as long as there are some: a restore needs them most when the
  // cloud folder, or the agent, is gone.
  const kept = (place: PlaceFacts): boolean =>
    Object.keys(place.copies).length > 0 || (facts.enabled && wanted.some((id) => place.role(id) !== "none"));
  // The places that the person picked come first.
  const shown = [
    ...facts.places.filter((place) => place.kind !== "computer"),
    ...facts.places.filter((place) => place.kind === "computer" && kept(place)),
  ];
  const places = shown
    .map((place): Omit<BackupPlace, "needsPerson"> => ({
      id: place.id,
      kind: place.kind,
      path: place.path,
      link: place.link,
      problem: place.problem,
      copying: place.copying,
      waiting: place.waiting,
      trying: place.trying,
      lastCopyAt: newest(
        Object.entries(place.copies).map(([id, at]) =>
          (ids.has(id) && place.role(id) === "whole") || place.kind === "computer" ? at : undefined,
        ),
      ),
      lastChatsAt: newest(
        Object.entries(place.chats).map(([id, at]) =>
          ids.has(id) && place.role(id) === "chats" ? at : undefined,
        ),
      ),
      online: place.online,
      home: wanted.length > 0 && wanted.every((id) => place.role(id) === "chats"),
      complete:
        place.problem === null &&
        !place.waiting &&
        wanted.every(
          (id) =>
            place.role(id) === "chats" ||
            (place.copies[id] !== undefined && place.elsewhere(id) && holdsAll(place.results.get(id))),
        ),
    }))
    .map((place): BackupPlace => ({ ...place, needsPerson: needsPerson(place, facts.now) }));
  const agents = facts.agents.map((agent) =>
    agentView(agent, facts.places, facts.protection(agent.id), agent.id === facts.halfRestored),
  );
  return {
    enabled: facts.enabled,
    historyDays: facts.historyDays,
    state: stateOf(facts, places, agents),
    lastCopyAt: newest(places.map((place) => place.lastCopyAt ?? undefined)),
    places,
    agents,
    home: facts.home,
  };
}
