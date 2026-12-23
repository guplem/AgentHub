import type { HTMLBundle, Server } from "bun";
import { readConfig, type Env } from "./config.ts";
import * as registry from "./features/index.ts";
import { adapters } from "./engine/adapters.ts";
import { createEngineRegistry, type EngineAdapter } from "./engine/registry.ts";
import { accessChecks } from "./http/access.ts";
import { createEventBus } from "./http/bus.ts";
import { localHosts } from "./http/guard.ts";
import type { Route } from "./http/router.ts";
import { startHttpServer } from "./http/server.ts";
import { createActivity } from "./platform/activity.ts";
import { buildInfo, type BuildInfo } from "./platform/build.ts";
import { probe } from "./platform/probe.ts";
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
function hostAllowList(): { readonly hosts: () => string[]; readonly allow: Services["allowHost"] } {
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

// Builds the services, starts every feature, then the HTTP server. When a step fails, the features
// that already started are stopped again.
export async function startApp(options: StartOptions): Promise<RunningApp> {
  const config = readConfig(options.env);
  const paths = agenthubPaths(config.home);
  const extraHosts = hostAllowList();
  const access = accessChecks();
  const services: Services = {
    env: options.env,
    config,
    paths,
    build: options.build ?? buildInfo(),
    bus: createEventBus(),
    engines: createEngineRegistry(options.env, options.adapters ?? adapters),
    now: () => new Date(),
    store: (name, schema, initial) => jsonStore(paths.stateFile(name), schema, initial),
    allowHost: extraHosts.allow,
    checkAccess: access.add,
    revokedOf: access.revokedOf,
    activity: createActivity(),
    requestExit: (reason) => {
      options.onExitRequest?.(reason);
    },
  };
  const features = options.features ?? serverFeatures;
  const started: ServerFeature[] = [];
  const stopStarted = async (): Promise<void> => {
    const stopping = started.splice(0).reverse();
    for (const feature of stopping) {
      await feature.stop?.(services);
      probe(`stopped ${feature.name}`);
    }
  };
  let server: Server<unknown>;
  try {
    if (options.demo === true) for (const feature of features) await feature.demo?.(services);
    for (const feature of features) {
      await feature.start?.(services);
      probe(`started ${feature.name}`);
      started.push(feature);
    }
    const routes: Route[] = features.flatMap((feature) => feature.routes?.(services) ?? []);
    const tokenPages = features.flatMap((feature) => feature.tokenPages?.(services) ?? []);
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
  const port = server.port ?? config.port;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    port,
    services,
    stop: async () => {
      probe("stopping http");
      await server.stop(true);
      probe("stopped http");
      await stopStarted();
    },
  };
}
