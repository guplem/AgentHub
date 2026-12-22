// A running app with fast backups, and one agent on a real temporary disk.
import { mkdir, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { startApp, type RunningApp } from "../../../../../src/server/app.ts";
import { createBackupsFeature } from "../../../../../src/server/features/backups/index.ts";
import type { BackupTimes } from "../../../../../src/server/features/backups/times.ts";
import type { ServerFeature } from "../../../../../src/server/services.ts";
import { feature as agents } from "../../../../../src/server/features/agents/index.ts";
import { Agent } from "../../../../../src/shared/agents.ts";
import { BackupsView } from "../../../../../src/shared/backups.ts";
import type { Surroundings } from "../../../../../src/server/features/backups/guard.ts";
import { put } from "./disk.ts";

// The data home and the agents are on one disk. Any other folder beside them is a disk of its own.
export const twoDisks = (root: string): Surroundings => ({
  synced: () => Promise.resolve([]),
  diskOf: async (path) => {
    const first = relative(await realpath(root), path).split(sep)[0] ?? "";
    return first === "home" || first === "agents" ? "main" : first;
  },
});

export const fast: BackupTimes = {
  settleMs: 60,
  maxWaitMs: 1_000,
  checkMs: 60_000,
  awayRetryMs: 50,
  retryMs: 50,
  arrivalsMs: 60,
};

export interface Hub {
  readonly app: RunningApp;
  readonly root: string;
  readonly place: string;
  readonly backup: string;
  readonly call: (method: string, path: string, body?: unknown) => Promise<Response>;
  readonly view: () => Promise<BackupsView>;
  readonly until: (what: (view: BackupsView) => boolean | Promise<boolean>) => Promise<BackupsView>;
  readonly addAgent: (name: string, files?: Record<string, string>) => Promise<Agent>;
  readonly addPlace: (path?: string) => Promise<BackupsView>;
}

export async function startHub(
  root: string,
  times: Partial<BackupTimes> = {},
  more: readonly ServerFeature[] = [],
  around: Partial<Surroundings> = {},
): Promise<Hub> {
  const app = await startApp({
    env: {
      AGENTHUB_HOME: join(root, "home"),
      AGENTHUB_PORT: "0",
      AGENTHUB_ENGINE: "fake",
      AGENTHUB_GITHUB: "fake",
      AGENTHUB_LANG: "en",
    },
    features: [
      agents,
      createBackupsFeature({ ...fast, ...times }, () => ({ ...twoDisks(root), ...around })),
      ...more,
    ],
  });
  const place = join(root, "Disco de seguridad");
  await mkdir(place, { recursive: true });
  const call: Hub["call"] = (method, path, body) =>
    fetch(`${app.url}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const view = async (): Promise<BackupsView> =>
    BackupsView.parse(await (await call("GET", "/api/backups")).json());
  return {
    app,
    root,
    place,
    backup: join(place, "Agent Hub Backup"),
    call,
    view,
    until: async (what) => {
      const end = Date.now() + 15_000;
      for (;;) {
        const now = await view();
        if (await what(now)) return now;
        if (Date.now() > end) throw new Error(`It never came: ${JSON.stringify(now, null, 2)}`);
        await Bun.sleep(20);
      }
    },
    addAgent: async (name, files = { "AGENTS.md": `I am ${name}` }) => {
      const folder = join(root, "agents", crypto.randomUUID());
      await mkdir(folder, { recursive: true });
      await put(folder, files);
      return Agent.parse(await (await call("POST", "/api/agents/add", { folder, name })).json());
    },
    addPlace: async (path = place) =>
      BackupsView.parse(await (await call("POST", "/api/backups/places", { path })).json()),
  };
}
