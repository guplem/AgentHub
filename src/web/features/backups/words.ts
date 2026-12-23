// Turns the state of the backups into the words and marks that the page shows.
import {
  chatsFolder,
  type BackupAgent,
  type BackupError,
  type BackupPlace,
  type BackupState,
  type BackupsView,
} from "../../../shared/backups.ts";
import type { AgentsHome, FolderAbout, SyncProgram } from "../../../shared/protection.ts";
import type { IconName } from "../../app/ui/index.ts";

// "2 minutes ago", "yesterday", in the person's language.
export function agoText(iso: string, now: number, language: string, justNow: string): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (Number.isNaN(seconds) || seconds < 60) return justNow;
  const words = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return words.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return words.format(-hours, "hour");
  return words.format(-Math.floor(hours / 24), "day");
}

// True once the person picked a place. The daily copies on this computer come by themselves.
export const hasPicked = (view: BackupsView): boolean =>
  view.places.some((place) => place.kind !== "computer");

// The name of a folder, as a person knows it: its last part, or the drive.
export function folderName(path: string): string {
  return (
    path
      .split(/[\\/]/)
      .filter((part) => part !== "")
      .at(-1) ?? path
  );
}

const programs: Readonly<Record<Exclude<SyncProgram, "other">, string>> = {
  "google-drive": "Google Drive",
  onedrive: "OneDrive",
  dropbox: "Dropbox",
  icloud: "iCloud Drive",
};

export const programName = (program: SyncProgram | null, other: string): string =>
  program === null || program === "other" ? other : programs[program];

// The name of a file for the person. A chat has only a technical one.
export const fileLabel = (path: string, chat: string): string =>
  path.startsWith(`${chatsFolder}/`) ? chat : path;

export type Tone = "good" | "calm" | "bad";

export const tones: Readonly<Record<BackupState, { readonly tone: Tone; readonly icon: IconName }>> = {
  safe: { tone: "good", icon: "shield" },
  copying: { tone: "calm", icon: "refresh" },
  offline: { tone: "calm", icon: "drive" },
  problem: { tone: "bad", icon: "warning" },
  "no-place": { tone: "calm", icon: "info" },
  nothing: { tone: "calm", icon: "info" },
  off: { tone: "calm", icon: "info" },
  part: { tone: "calm", icon: "info" },
  "same-disk": { tone: "calm", icon: "info" },
};

// The keys of the texts of a folder. GitHub has its own words for its problems (`githubKey`).
export type PlaceKey =
  | "place-ok"
  | "place-waiting"
  | "place-copying"
  | "place-offline"
  | "place-offline-never"
  | "place-full"
  | "place-cannot-write"
  | "place-changed"
  | "place-home"
  | "computer-ok"
  | "computer-full"
  | "computer-cannot-write"
  | "computer-changed";

// When something last went to a place. For the agents of the same cloud, that is their chats.
export const lastAt = (place: BackupPlace): string | null => place.lastCopyAt ?? place.lastChatsAt;

export function placeKey(place: BackupPlace): PlaceKey {
  if (place.kind === "computer" && place.copying === null) {
    if (place.problem === "full" || place.problem === "changed") return `computer-${place.problem}`;
    if (place.problem !== null) return "computer-cannot-write";
    if (place.lastCopyAt !== null) return "computer-ok";
  }
  if (place.problem === "offline") return lastAt(place) === null ? "place-offline-never" : "place-offline";
  if (place.problem === "full" || place.problem === "changed") return `place-${place.problem}`;
  if (place.problem !== null) return "place-cannot-write";
  if (place.copying !== null && place.copying.total > 0) return "place-copying";
  if (place.home) return "place-home";
  return place.lastCopyAt === null ? "place-waiting" : "place-ok";
}

// The keys of the texts for one agent whose copies are on.
export type AgentKey =
  | `agent-${NonNullable<BackupAgent["problem"]>}`
  | "agentOnline"
  | "agentOnlineCopied"
  | "agentSameDisk"
  | "agentNone"
  | "agentNever"
  | "agentCopied";

// Null for an agent with its own copy, which has the words of GitHub.
export function agentKey(agent: BackupAgent): AgentKey | null {
  if (agent.problem !== null) return `agent-${agent.problem}`;
  const copied = agent.lastCopyAt !== null;
  switch (agent.protection.by) {
    case "online":
      return copied ? "agentOnlineCopied" : "agentOnline";
    case "same-disk":
      return copied ? "agentSameDisk" : "agentNever";
    case "none":
      return "agentNone";
    case "own-copy":
      return copied ? "agentCopied" : null;
    case "copied":
      return copied ? "agentCopied" : agent.ownCopy ? null : "agentNever";
  }
}

// The words of a folder that the person looks at, before an agent lives in it.
export type FolderKey =
  "folder-online" | "folder-copied" | "folder-own" | "folder-same-disk" | "folder-none" | "folder-off";

export function folderKey({ protection, enabled }: FolderAbout): FolderKey {
  switch (protection.by) {
    case "online":
    case "copied":
    case "same-disk":
      return `folder-${protection.by}`;
    case "own-copy":
      return "folder-own";
    case "none":
      return enabled ? "folder-none" : "folder-off";
  }
}

type GitHubProblem = Exclude<NonNullable<BackupPlace["problem"]>, "full">;
export type GitHubKey = `place-${GitHubProblem}` | "place-offline-never";

// The words of a problem with GitHub, or null when there is none.
export function githubKey(place: BackupPlace): GitHubKey | null {
  if (place.kind !== "github" || place.problem === null) return null;
  if (place.problem === "offline" && place.lastCopyAt === null) return "place-offline-never";
  return `place-${place.problem === "full" ? "cannot-write" : place.problem}`;
}

// The copy to show at the top while one runs: the one with the most left to do.
export function copyingNow(view: BackupsView): NonNullable<BackupPlace["copying"]> | null {
  const running = view.places.map((place) => place.copying).filter((copying) => copying !== null);
  return running.sort((a, b) => b.total - b.done - (a.total - a.done))[0] ?? null;
}

const errors: readonly BackupError[] = [
  "not-found",
  "folder-missing",
  "already-added",
  "holds-agent",
  "inside-agent",
  "cannot-write",
  "inside-backup",
  "busy",
];

export function errorKey(failure: unknown): `error-${BackupError}` | "failed" {
  const message = failure instanceof Error ? failure.message : "";
  const known = errors.find((error) => error === message);
  return known === undefined ? "failed" : `error-${known}`;
}

// The words about the folder of the new agents.
export type HomeKey = "homeOnline" | "homeCopied" | "homeSameDisk" | "homeHere" | "homeDisk";

export function homeKey(home: AgentsHome): HomeKey {
  switch (home.protection.by) {
    case "online":
      return "homeOnline";
    case "copied":
      return "homeCopied";
    case "same-disk":
      return "homeSameDisk";
    case "own-copy":
    case "none":
      return home.sameDisk ? "homeHere" : "homeDisk";
  }
}
