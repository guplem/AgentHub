// What the top card says about the backups: what is safe, what is not, and what is wrong.
import type { BackupAgent, BackupPlace, BackupsView, SkippedFile } from "../../../shared/backups.ts";

// The agents with no copy anywhere, because the person turned their switch off.
export const uncopied = (view: BackupsView): readonly BackupAgent[] =>
  view.agents.filter(
    (agent) => !agent.backup && agent.protection.by !== "online" && agent.protection.by !== "own-copy",
  );

// True when an agent is safe, but the chats with it are only on this computer.
export const chatsOnlyHere = (view: BackupsView): boolean =>
  view.agents.some((agent) => agent.backup && agent.protection.chatsHere);

// The states whose card says when the last copy was. A problem is no such state: the time of each agent
// then tells how old its copy is.
const timed: readonly BackupsView["state"][] = ["safe", "copying", "offline", "part", "same-disk"];

// When the last copy was, as the top card says it, or null when that card tells something else. The
// lines below then leave it out, because the same words seven times say nothing.
export function lastShown(view: BackupsView, ago: (iso: string) => string): string | null {
  return timed.includes(view.state) && view.lastCopyAt !== null ? ago(view.lastCopyAt) : null;
}

// True when some agent has no copy and the person has picked no place yet. The daily copies on this
// computer are no place of theirs.
export const needsFirstPlace = (view: BackupsView): boolean =>
  view.state === "no-place" ||
  (view.state === "part" && view.places.every((place) => place.kind === "computer"));

// How many names fit in a title.
const mostNames = 3;

export type Headline =
  | `state-${BackupsView["state"]}`
  | "state-all-but"
  | "state-all-but-many"
  | "state-none-on"
  | "state-elsewhere";

// The title. It never calls all agents safe while one of them has no copy.
export function headline(view: BackupsView): Headline {
  const left = uncopied(view).length;
  if (view.state === "safe" && left > 0) return left > mostNames ? "state-all-but-many" : "state-all-but";
  if (view.state === "nothing" && view.agents.length > 0)
    return left > 0 ? "state-none-on" : "state-elsewhere";
  return `state-${view.state}`;
}

export type Trouble =
  // `other`: another place of the person that has a current copy of every agent.
  | { readonly kind: "place"; readonly place: BackupPlace; readonly other: BackupPlace | null }
  | { readonly kind: "agent"; readonly agent: BackupAgent }
  | { readonly kind: "file"; readonly agent: BackupAgent; readonly file: SkippedFile };

const waits = (place: BackupPlace): boolean => place.problem === "offline" || place.problem === "slow";

// The one thing that needs the person first. Null when nothing does.
export function troubleOf(view: BackupsView): Trouble | null {
  if (view.state !== "problem") return null;
  const place = (found: BackupPlace): Trouble => ({
    kind: "place",
    place: found,
    other:
      view.places.find((each) => each.kind !== "computer" && each.id !== found.id && each.complete) ?? null,
  });
  const bad = view.places.find((each) => each.needsPerson && !waits(each));
  if (bad !== undefined) return place(bad);
  const wanted = view.agents.filter((agent) => agent.backup);
  const broken = wanted.find((agent) => agent.problem !== null);
  if (broken !== undefined) return { kind: "agent", agent: broken };
  for (const agent of wanted) {
    const file = agent.skipped.find(({ reason }) => reason === "name" || reason === "too-big");
    if (file !== undefined) return { kind: "file", agent, file };
  }
  const away = view.places.find((each) => each.needsPerson);
  return away === undefined ? null : place(away);
}
