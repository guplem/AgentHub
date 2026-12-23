// The profiles of this Agent Hub, in the state folder of the first one (`src/shared/profiles.ts`).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { AgentColor } from "../../shared/agent-colors.ts";
import { isPortFree } from "../platform/port.ts";
import type { AgentHubPaths } from "../state/paths.ts";
import { jsonStore, type JsonStore } from "../state/store.ts";

export const StoredProfile = z.object({
  id: z.string().regex(/^[a-z0-9]{1,40}$/),
  name: z.string(),
  color: AgentColor,
  // The hash, never the password.
  password: z.string().nullable(),
  port: z.number().int().min(1).max(65535),
  // The folder for the agents of this person, such as "Agents - Ana". It stays after a change of name.
  folder: z.string(),
});
export type StoredProfile = z.infer<typeof StoredProfile>;

const StoredProfiles = z.object({
  main: z.object({ name: z.string().nullable(), color: AgentColor, password: z.string().nullable() }),
  others: z.array(StoredProfile),
});
export type StoredProfiles = z.infer<typeof StoredProfiles>;

const none = (): StoredProfiles => ({ main: { name: null, color: "blue", password: null }, others: [] });

const fileOf = (paths: AgentHubPaths): string => paths.stateFile("profiles");

// A second copy. With the list broken, everybody but the first person would be gone, and no password would
// count any more.
const copyOf = (paths: AgentHubPaths): string => paths.stateFile("profiles-copy");

function readFrom(file: string): StoredProfiles | null {
  try {
    return StoredProfiles.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

export function profilesStore(paths: AgentHubPaths): JsonStore<StoredProfiles> {
  const list = jsonStore(fileOf(paths), StoredProfiles, () => readFrom(copyOf(paths)) ?? none());
  const copy = jsonStore(copyOf(paths), StoredProfiles, none);
  return {
    read: () => list.read(),
    write: async (value) => {
      await list.write(value);
      await copy.write(value);
    },
    update: async (change) => {
      const changed = await list.update(change);
      await copy.write(changed);
      return changed;
    },
  };
}

export const profileHome = (paths: AgentHubPaths, id: string): string => join(paths.home, "profiles", id);

// For the command line and the tray, which only look.
export const readProfiles = (paths: AgentHubPaths): StoredProfiles =>
  readFrom(fileOf(paths)) ?? readFrom(copyOf(paths)) ?? none();

// A free port that belongs to no profile, also while Agent Hub does not run.
export function isPortOpen(paths: AgentHubPaths): (port: number) => boolean {
  const taken = new Set(readProfiles(paths).others.map((profile) => profile.port));
  return (port) => !taken.has(port) && isPortFree(port);
}
