import type { HTMLBundle, Server } from "bun";
import { z } from "zod";
import { mainProfile } from "../shared/profiles.ts";
import { readConfig, type AppConfig, type Env } from "./config.ts";
import * as registry from "./features/index.ts";
import { adapters } from "./engine/adapters.ts";
import { createEngineRegistry, type EngineAdapter } from "./engine/registry.ts";
import { accessChecks, type AccessChecks } from "./http/access.ts";
import { createEventBus } from "./http/bus.ts";
import { localHosts } from "./http/guard.ts";
import type { Route } from "./http/router.ts";
import { startHttpServer } from "./http/server.ts";
import { createActivity } from "./platform/activity.ts";
import { buildInfo, type BuildInfo } from "./platform/build.ts";
import { pathsOfProfile, ProfileHost, type OpenProfile } from "./profiles/host.ts";
import type { ExitReason, ServerFeature, Services } from "./services.ts";
import { agenthubPaths } from "./state/paths.ts";
import { jsonStore } from "./state/store.ts";

export interface StartOptions {
  readonly env: Env;
  // The engine adapters, for a test: the real ones when absent.
  readonly adapters?: readonly EngineAdapter[];
  readonly webPage?: HTMLBundle;
  readonly webFiles?: Readonly<Record<string, string>>;
  readonly build?: BuildInfo;
  readonly features?: readonly ServerFeature[];
  // Runs each feature's `demo` hook first. Only the demo server sets it.
  readonly demo?: boolean;
  // Called when a feature asks the process to end. `agenthub run` stops the app and exits.
  readonly onExitRequest?: (reason: ExitReason) => void;
}

export interface RunningApp {
  readonly url: string;
  readonly port: number;
  readonly services: Services;
  readonly stop: () => Promise<void>;
}

export const serverFeatures: readonly ServerFeature[] = Object.values(registry).sort((a, b) =>
  a.name.localeCompare(b.name),
);

// Counts each allowed host, so that two features may allow the same host and each undo removes one.
interface HostList {
  readonly hosts: () => string[];
  readonly allow: Services["allowHost"];
}

function hostAllowList(): HostList {
  const counts = new Map<string, number>();
  return {
    hosts: () => [...counts.keys()],
    allow: (host) => {
      counts.set(host, (counts.get(host) ?? 0) + 1);
      let undone = false;
      return () => {
        if (undone) return;
        undone = true;
        const left = (counts.get(host) ?? 1) - 1;
        if (left === 0) counts.delete(host);
        else counts.set(host, left);
      };
    },
  };
}

// One profile that this process serves.
interface Seat {
  readonly config: AppConfig;
  readonly profile: Services["profile"];
  readonly profiles: Services["profiles"];
  // Null for the first profile.
  readonly main: Services | null;
}

function createServices(options: StartOptions, seat: Seat, access: AccessChecks, hosts: HostList): Services {
  const { config, main } = seat;
  const paths = agenthubPaths(config.home);
  const services: Services = {
    env: options.env,
    config,
    paths,
    profile: seat.profile,
    profiles: seat.profiles,
    get main() {
      return main ?? services;
    },
    build: main?.build ?? options.build ?? buildInfo(),
    bus: createEventBus(),
    engines: main?.engines ?? createEngineRegistry(options.env, options.adapters ?? adapters),
    now: () => new Date(),
    store: (name, schema, initial) => jsonStore(paths.stateFile(name), schema, initial),
    allowHost: hosts.allow,
    checkAccess: access.add,
    revokedOf: access.revokedOf,
    // One tray and one update for everybody.
    activity: main?.activity ?? createActivity(),
    requestExit: (reason) => {
      options.onExitRequest?.(reason);
    },
  };
  return services;
}

// Builds the services, starts every feature, then the HTTP server. When a step fails, the features
// that already started are stopped again.
async function startSeat(options: StartOptions, seat: Seat): Promise<OpenProfile> {
  const { config, main } = seat;
  const extraHosts = hostAllowList();
  const access = accessChecks();
  const services = createServices(options, seat, access, extraHosts);
  const all = options.features ?? serverFeatures;
  const shared = main === null ? [] : all.filter((feature) => feature.shared === true);
  const own = all.filter((feature) => !shared.includes(feature));
  const servicesOf = (feature: ServerFeature): Services =>
    main !== null && shared.includes(feature) ? main : services;
  const started: ServerFeature[] = [];
  const unsubscribe = main?.bus.subscribe((envelope) => {
    if (shared.some((feature) => envelope.type.startsWith(`${feature.name}.`)))
      services.bus.publish({ type: envelope.type, schema: z.unknown() }, envelope.data);
  });
  const stopStarted = async (): Promise<void> => {
    unsubscribe?.();
    const stopping = started.splice(0).reverse();
    for (const feature of stopping) await feature.stop?.(services);
  };
  let server: Server<unknown>;
  try {
    if (options.demo === true && main === null) for (const feature of own) await feature.demo?.(services);
    for (const feature of own) {
      await feature.start?.(services);
      started.push(feature);
    }
    const routes: Route[] = all.flatMap((feature) => feature.routes?.(servicesOf(feature)) ?? []);
    const tokenPages = all.flatMap((feature) => feature.tokenPages?.(servicesOf(feature)) ?? []);
    server = startHttpServer({
      port: config.port,
      routes,
      tokenPages,
      bus: services.bus,
      allowedHosts: (port) => [...localHosts(port), ...extraHosts.hosts()],
      checkAccess: access.run,
      ...(options.webPage === undefined ? {} : { webPage: options.webPage }),
      ...(options.webFiles === undefined ? {} : { webFiles: options.webFiles }),
    });
  } catch (error) {
    await stopStarted();
    throw error;
  }
  return {
    services,
    port: server.port ?? config.port,
    stop: async () => {
      await server.stop(true);
      await stopStarted();
    },
    forget: async () => {
      const ends = await Promise.allSettled(own.map(async (feature) => feature.forget?.(services)));
      // The data home then stays, so nothing is lost that a feature could not keep.
      for (const end of ends) if (end.status === "rejected") throw end.reason;
    },
  };
}

export async function startApp(options: StartOptions): Promise<RunningApp> {
  const profiles: ProfileHost = new ProfileHost(({ id, port, folder }, main) =>
    startSeat(options, {
      config: { home: pathsOfProfile(main, id).home, port, portSource: "stored" },
      profile: { id, agentsFolder: folder },
      profiles,
      main,
    }),
  );
  const main = await startSeat(options, {
    config: readConfig(options.env),
    profile: { id: mainProfile, agentsFolder: "Agents" },
    profiles,
    main: null,
  });
  await profiles.start(main);
  return {
    url: `http://127.0.0.1:${String(main.port)}`,
    port: main.port,
    services: main.services,
    stop: async () => {
      await profiles.stop();
      await main.stop();
    },
  };
}
