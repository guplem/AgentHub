import type { z } from "zod";
import type { CreateProfileBody, Profile } from "../shared/profiles.ts";
import type { AppConfig, Env } from "./config.ts";
import type { EngineRegistry } from "./engine/registry.ts";
import type { AccessCheck } from "./http/access.ts";
import type { EventBus } from "./http/bus.ts";
import type { Route } from "./http/router.ts";
import type { TokenPages } from "./http/token-pages.ts";
import type { Activity } from "./platform/activity.ts";
import type { BuildInfo } from "./platform/build.ts";
import type { AgentHubPaths } from "./state/paths.ts";
import type { JsonStore } from "./state/store.ts";

export type ExitReason = "quit" | "restart";

// The people who share this Agent Hub (`src/server/profiles/host.ts`). Passwords come as a hash.
export interface Profiles {
  readonly list: () => Promise<Profile[]>;
  // `from` is the profile of the person who asks. `hash` is the password for their own profile.
  readonly create: (from: string, body: CreateProfileBody, hash: string | null) => Promise<Profile>;
  readonly rename: (id: string, name: string) => Promise<Profile>;
  readonly setPassword: (id: string, hash: string | null) => Promise<void>;
  readonly passwordOf: (id: string) => Promise<string | null>;
  readonly remove: (id: string) => Promise<void>;
  readonly moveAddress: (id: string) => Promise<Profile>;
  // Where the other people keep their data, also those whose profile does not run now.
  readonly othersOf: (id: string) => Promise<AgentHubPaths[]>;
}

// What every server feature receives. Add a field here only for a need that many features share.
export interface Services {
  readonly env: Env;
  // Whose Agent Hub this is. Each profile has its own services, with its own home, port and events.
  readonly profile: {
    readonly id: string;
    // The name of the folder for new agents.
    readonly agentsFolder: string;
  };
  // The services of the first profile, which hold what is the same for every person. For the first
  // profile, they are these ones.
  readonly main: Services;
  readonly profiles: Profiles;
  readonly config: AppConfig;
  readonly paths: AgentHubPaths;
  readonly build: BuildInfo;
  readonly bus: EventBus;
  // The engines. Run a turn with `runGuardedTurn` (`src/server/engine/turn.ts`).
  readonly engines: EngineRegistry;
  readonly now: () => Date;
  // One JSON file in the state folder, named after the feature, such as `agents` or `backups.settings`.
  readonly store: <T>(name: string, schema: z.ZodType<T>, initial: () => T) => JsonStore<T>;
  // Lets one more host reach the API, as the Host header names it: `name` or `name:port`, such as a
  // Tailscale name. Returns the undo. Two features may allow the same host; each undo removes one.
  readonly allowHost: (host: string) => () => void;
  // Adds a check that every `/api` request and the event socket must pass, after the Host/Origin
  // guard. The first refusal wins. Returns the undo. The `remote` feature trusts devices with it.
  readonly checkAccess: (check: AccessCheck) => () => void;
  // For a request that passed the checks: whether the device that sent it lost its access since then,
  // such as one that the person removed. Ask it before each answer of something that lives longer.
  readonly revokedOf: (request: Request) => () => boolean;
  // What Agent Hub is busy with. Mark a running turn as "working" and a question for the person as
  // "needs_you"; the tray shows it, and an update waits until `activity.isIdle()`.
  readonly activity: Activity;
  // Asks the process to end: "quit" stops Agent Hub, "restart" makes the supervisor start it again
  // at once, such as after an update. Without a supervisor, both end the process.
  readonly requestExit: (reason: ExitReason) => void;
}

// One server feature. List it in `src/server/features/index.ts`. Features start in the order of
// their names, so a feature must not depend on another one having started.
export interface ServerFeature {
  readonly name: string;
  // The feature is the same for every profile, such as the AI. It runs once, with the services of the
  // first profile, and its events, whose names start with its own, reach the pages of every profile.
  readonly shared?: boolean;
  readonly routes?: (services: Services) => readonly Route[];
  // Pages outside `/api` whose address holds a secret token, such as the panels.
  readonly tokenPages?: (services: Services) => TokenPages;
  readonly start?: (services: Services) => Promise<void> | void;
  readonly stop?: (services: Services) => Promise<void> | void;
  // The person removed the profile. Runs after `stop`, and takes away what is not in the data home.
  readonly forget?: (services: Services) => Promise<void> | void;
  // Writes example data for `bun run demo`. Runs once, in a fresh temporary home, before `start`.
  readonly demo?: (services: Services) => Promise<void> | void;
}
