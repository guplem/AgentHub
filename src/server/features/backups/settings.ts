// What the backups keep on the disk: the choices of the person, the places, and when each copy was
// made. It also opens the destination of each place.
import { z } from "zod";
import type { BackupPlace } from "../../../shared/backups.ts";
import type { Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { samePath } from "../agents/index.ts";
import { chatArchive, type ChatArchive } from "../chats/index.ts";
import { folderDestination, type Destination } from "./destination.ts";
import type { RepositoryName } from "./github/api.ts";
import { githubDestination } from "./github/destination.ts";
import { commitMessage } from "./github/index.ts";
import type { GitHubService } from "./github/service.ts";
import { rootOf } from "./place.ts";

// The first versions kept folders only, with no `kind`.
const FolderPlace = z.object({
  kind: z.literal("folder").default("folder"),
  id: z.string(),
  path: z.string(),
});
const GitHubPlace = z.object({
  kind: z.literal("github"),
  id: z.string(),
  owner: z.string(),
  name: z.string(),
  branch: z.string(),
});
export type StoredPlace = z.infer<typeof FolderPlace> | z.infer<typeof GitHubPlace>;

const Settings = z.object({
  enabled: z.boolean(),
  historyDays: z.number().int(),
  places: z.array(z.union([GitHubPlace, FolderPlace])),
});
export type Settings = z.infer<typeof Settings>;

const PlaceStatus = z.object({
  // True once the place held a copy.
  opened: z.boolean(),
  // When each agent last had a current copy, by agent id.
  copies: z.record(z.string(), z.string()),
});
export type PlaceStatus = z.infer<typeof PlaceStatus>;
export const Status = z.object({ places: z.record(z.string(), PlaceStatus) });
export type Status = z.infer<typeof Status>;

export const firstSettings = (): Settings => ({ enabled: true, historyDays: 14, places: [] });

export const settingsStore = (services: Services): JsonStore<Settings> =>
  services.store("backups", Settings, firstSettings);

// Puts a place in the settings before the backups start. Only the demo does this.
export async function addPlaceToStore(services: Services, path: string): Promise<void> {
  const place = { kind: "folder", id: crypto.randomUUID(), path } as const;
  await settingsStore(services).write({ ...firstSettings(), places: [place] });
}

export const holdsFolder = (settings: Settings, path: string): boolean =>
  settings.places.some((place) => place.kind === "folder" && samePath(place.path, path));

export const sameRepository = (place: StoredPlace, repo: RepositoryName): boolean =>
  place.kind === "github" && place.owner === repo.owner && place.name === repo.name;

// How the page names a place.
export function shownPlace(place: StoredPlace): Pick<BackupPlace, "id" | "kind" | "path" | "link"> {
  if (place.kind === "folder") return { id: place.id, kind: "folder", path: place.path, link: null };
  const path = `${place.owner}/${place.name}`;
  return { id: place.id, kind: "github", path, link: `https://github.com/${path}` };
}

export interface OpenOptions {
  readonly services: Services;
  readonly github: GitHubService;
  readonly historyDays: () => number;
  readonly hadCopies: () => boolean;
}

export function openDestination(place: StoredPlace, options: OpenOptions): Destination {
  const { services } = options;
  // Agent Hub's own data holds logins, so it never goes to a backup. The chats go by themselves.
  const own = services.paths.state;
  const chats = (): ChatArchive | null => chatArchive(services);
  if (place.kind === "github") {
    return githubDestination({
      id: place.id,
      remote: options.github.remote(place),
      now: services.now,
      exclude: [own],
      chats,
      message: commitMessage(services.env),
    });
  }
  return folderDestination({
    ...place,
    now: services.now,
    historyDays: options.historyDays,
    hadCopies: options.hadCopies,
    exclude: [own, rootOf(place.path)],
    chats,
  });
}
