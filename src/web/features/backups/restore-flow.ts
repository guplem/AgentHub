// The steps of a restore, as plain data: which question comes now, and what "go back" does.
import type { Agent } from "../../../shared/agents.ts";
import type { FoundAgent, RestoreBody, RestoreSource } from "../../../shared/backups.ts";

export interface RestoreChoices {
  readonly source: RestoreSource | null;
  readonly agent: FoundAgent | null;
  // Undefined until the person picks. Null is the newest copy.
  readonly day: string | null | undefined;
}

export const noChoices: RestoreChoices = { source: null, agent: null, day: undefined };
export const stepCount = 4;

export type RestoreStep = "where" | "agent" | "copy" | "to";
const steps: readonly RestoreStep[] = ["where", "agent", "copy", "to"];

export function stepOf(choices: RestoreChoices): { readonly step: RestoreStep; readonly number: number } {
  const step =
    choices.source === null
      ? "where"
      : choices.agent === null
        ? "agent"
        : choices.day === undefined
          ? "copy"
          : "to";
  return { step, number: steps.indexOf(step) + 1 };
}

export function goBack(choices: RestoreChoices): RestoreChoices {
  if (choices.day !== undefined) return { ...choices, day: undefined };
  if (choices.agent !== null) return { ...choices, agent: null };
  return noChoices;
}

// The agent in the list that a found copy belongs to: the same one, or else the only one with its name.
export function matchingAgent(found: FoundAgent, agents: readonly Agent[]): Agent | null {
  const same = agents.find((agent) => agent.id === found.agentId);
  if (same !== undefined) return same;
  const named = agents.filter((agent) => agent.name.toLowerCase() === found.name.toLowerCase());
  return named.length === 1 ? (named[0] ?? null) : null;
}

// The agents of the list that have no copy in a backup.
export function missingFrom<A extends Pick<Agent, "id" | "name">>(
  found: readonly FoundAgent[],
  agents: readonly A[],
): A[] {
  const known = new Set(agents.map((agent) => agent.id));
  const ids = new Set(found.map((copy) => copy.agentId));
  // A copy of an agent that is no longer in the list may be of one that was added again.
  const loose = new Set(
    found
      .filter((copy) => copy.agentId === null || !known.has(copy.agentId))
      .map((copy) => copy.name.toLowerCase()),
  );
  return agents.filter((agent) => !ids.has(agent.id) && !loose.has(agent.name.toLowerCase()));
}

const plainName = (name: string): string => name.trim().toLowerCase();

// The names that more than one agent has, in lower case.
export function repeatedNames(agents: readonly { readonly name: string }[]): ReadonlySet<string> {
  const names = agents.map((agent) => plainName(agent.name));
  return new Set(names.filter((name, index) => names.indexOf(name) !== index));
}
export const isRepeated = (names: ReadonlySet<string>, name: string): boolean => names.has(plainName(name));

// The days to offer. One that holds the same as the newest copy says nothing new.
export const earlierDays = (agent: FoundAgent): readonly string[] =>
  agent.copiedAt === null ? agent.days : agent.days.filter((day) => day !== agent.sameAsNewest);

export function restoreBody(
  choices: RestoreChoices,
  to: RestoreBody["to"],
  language: RestoreBody["language"],
): RestoreBody | null {
  const { source, agent, day } = choices;
  if (source === null || agent === null || day === undefined) return null;
  return { source, key: agent.key, day, to, language };
}

// A day such as "2026-12-21" in words: "yesterday", "Monday 14 December".
export function dayText(
  day: string,
  now: Date,
  language: string,
  words: { readonly today: string; readonly yesterday: string },
): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const at = new Date(year, month - 1, date);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - at.getTime()) / 86_400_000);
  if (days === 0) return words.today;
  if (days === 1) return words.yesterday;
  return new Intl.DateTimeFormat(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(year === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(at);
}
