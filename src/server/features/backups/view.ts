import type { Agent } from "../../../shared/agents.ts";
import type {
  BackupAgent,
  BackupPlace,
  BackupState,
  BackupsView,
  PlaceProblem,
  SkippedFile,
} from "../../../shared/backups.ts";
import type { AgentResult, CopyingNow } from "./worker.ts";

export interface PlaceFacts {
  readonly id: string;
  readonly path: string;
  readonly problem: PlaceProblem | null;
  readonly copying: CopyingNow | null;
  readonly waiting: boolean;
  // When each agent last had a current copy here.
  readonly copies: Readonly<Record<string, string>>;
  readonly results: ReadonlyMap<string, AgentResult>;
}

export interface BackupFacts {
  readonly enabled: boolean;
  readonly historyDays: number;
  readonly agents: readonly Agent[];
  readonly halfRestored: string | null;
  readonly places: readonly PlaceFacts[];
  readonly now: Date;
}

// A disk that is away is normal for a while. After this long, the person should connect it.
const awayLimitMs = 7 * 24 * 60 * 60 * 1000;
const shownSkipped = 10;

const newest = (times: readonly (string | undefined)[]): string | null =>
  times
    .filter((time) => time !== undefined)
    .sort()
    .at(-1) ?? null;

function agentView(agent: Agent, places: readonly PlaceFacts[], halfRestored: boolean): BackupAgent {
  const results = places.map((place) => place.results.get(agent.id)).filter((result) => result !== undefined);
  // A file counts only when no place has it.
  const skipped = new Map<string, SkippedFile>();
  for (const file of results[0]?.skipped ?? []) {
    const everywhere = results.every((result) => result.skipped.some((other) => other.path === file.path));
    if (everywhere) skipped.set(file.path, file);
  }
  return {
    id: agent.id,
    name: agent.name,
    color: agent.color,
    icon: agent.icon,
    backup: agent.backup,
    lastCopyAt: newest(places.map((place) => place.copies[agent.id])),
    problem: halfRestored
      ? "half-restored"
      : agent.backup
        ? (results.find((result) => result.problem !== null)?.problem ?? null)
        : null,
    skipped: agent.backup ? [...skipped.values()].slice(0, shownSkipped) : [],
  };
}

// True when a place needs the person. A disk that is away only does after some days.
export function needsPerson(place: BackupPlace, now: Date): boolean {
  if (place.problem === null) return false;
  if (place.problem !== "offline") return true;
  return place.lastCopyAt === null || now.getTime() - Date.parse(place.lastCopyAt) > awayLimitMs;
}

function stateOf(
  facts: BackupFacts,
  places: readonly BackupPlace[],
  agents: readonly BackupAgent[],
): BackupState {
  if (!facts.enabled) return "off";
  if (places.length === 0) return "no-place";
  const wanted = agents.filter((agent) => agent.backup);
  if (wanted.length === 0) return "nothing";
  if (places.some((place) => needsPerson(place, facts.now))) return "problem";
  if (wanted.some((agent) => agent.problem !== null)) return "problem";
  // A file that is open now comes by itself. One that no place takes needs the person.
  if (wanted.some((agent) => agent.skipped.some((file) => file.reason !== "busy"))) return "problem";
  if (places.some((place) => place.problem === null && place.waiting)) return "copying";
  if (places.some((place) => place.problem !== null)) return "offline";
  if (wanted.some((agent) => agent.lastCopyAt === null)) return "copying";
  return "safe";
}

// What the page shows, from what the workers know.
export function backupsView(facts: BackupFacts): BackupsView {
  const ids = new Set(facts.agents.filter((agent) => agent.backup).map((agent) => agent.id));
  const places = facts.places.map((place): BackupPlace => ({
    id: place.id,
    kind: "folder",
    path: place.path,
    problem: place.problem,
    copying: place.copying,
    waiting: place.waiting,
    lastCopyAt: newest(Object.entries(place.copies).map(([id, at]) => (ids.has(id) ? at : undefined))),
  }));
  const agents = facts.agents.map((agent) => agentView(agent, facts.places, agent.id === facts.halfRestored));
  return {
    enabled: facts.enabled,
    historyDays: facts.historyDays,
    state: stateOf(facts, places, agents),
    lastCopyAt: newest(places.map((place) => place.lastCopyAt ?? undefined)),
    places,
    agents,
  };
}
