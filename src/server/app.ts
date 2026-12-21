import type { HTMLBundle } from "bun";
import { readConfig, type Env } from "./config.ts";
import * as registry from "./features/index.ts";
import { createEventBus } from "./http/bus.ts";
import { localHosts } from "./http/guard.ts";
import type { Route } from "./http/router.ts";
import { startHttpServer } from "./http/server.ts";
import { buildInfo, type BuildInfo } from "./platform/build.ts";
import type { ServerFeature, Services } from "./services.ts";
import { agenthubPaths } from "./state/paths.ts";
import { jsonStore } from "./state/store.ts";

export interface StartOptions {
  readonly env: Env;
  readonly webPage?: HTMLBundle;
  readonly build?: BuildInfo;
  readonly features?: readonly ServerFeature[];
}

export interface RunningApp {
  readonly url: string;
  readonly port: number;
  readonly services: Services;
  readonly stop: () => Promise<void>;
}

export const serverFeatures: readonly ServerFeature[] = Object.values(registry);

// Builds the services, starts every feature, then the HTTP server.
export async function startApp(options: StartOptions): Promise<RunningApp> {
  const config = readConfig(options.env);
  const paths = agenthubPaths(config.home);
  const extraHosts = new Set<string>();
  const services: Services = {
    env: options.env,
    config,
    paths,
    build: options.build ?? buildInfo(),
    bus: createEventBus(),
    now: () => new Date(),
    store: (name, schema, initial) => jsonStore(paths.stateFile(name), schema, initial),
    allowHost: (host) => {
      extraHosts.add(host);
      return () => extraHosts.delete(host);
    },
  };
  const features = options.features ?? serverFeatures;
  for (const feature of features) await feature.start?.(services);
  const routes: Route[] = features.flatMap((feature) => feature.routes?.(services) ?? []);
  const server = startHttpServer({
    port: config.port,
    routes,
    bus: services.bus,
    allowedHosts: (port) => [...localHosts(port), ...extraHosts],
    ...(options.webPage === undefined ? {} : { webPage: options.webPage }),
  });
  const port = server.port ?? config.port;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    port,
    services,
    stop: async () => {
      await server.stop(true);
      for (const feature of [...features].reverse()) await feature.stop?.(services);
    },
  };
}
