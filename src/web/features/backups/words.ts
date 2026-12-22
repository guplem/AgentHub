// Turns the state of the backups into the words and marks that the page shows.
import {
  chatsFolder,
  type BackupError,
  type BackupPlace,
  type BackupState,
  type BackupsView,
} from "../../../shared/backups.ts";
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

// The name of a folder, as a person knows it: its last part, or the drive.
export function folderName(path: string): string {
  return (
    path
      .split(/[\\/]/)
      .filter((part) => part !== "")
      .at(-1) ?? path
  );
}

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
  | "place-changed";

export function placeKey(place: BackupPlace): PlaceKey {
  if (place.problem === "offline") return place.lastCopyAt === null ? "place-offline-never" : "place-offline";
  if (place.problem === "full" || place.problem === "changed") return `place-${place.problem}`;
  if (place.problem !== null) return "place-cannot-write";
  if (place.copying !== null && place.copying.total > 0) return "place-copying";
  return place.lastCopyAt === null ? "place-waiting" : "place-ok";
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
  "busy",
];

export function errorKey(failure: unknown): `error-${BackupError}` | "failed" {
  const message = failure instanceof Error ? failure.message : "";
  const known = errors.find((error) => error === message);
  return known === undefined ? "failed" : `error-${known}`;
}
