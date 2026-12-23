// Asks this computer which folders a cloud program keeps online, and which disk holds a path.
import { join } from "node:path";
import { z } from "zod";
import {
  cloudPrograms,
  linuxClouds,
  macClouds,
  windowsClouds,
  type CloudReport,
} from "../../platform/cloud-folders.ts";
import { macDiskOf } from "../../platform/mac-facts.ts";
import { linuxDiskOf } from "../../platform/mounts.ts";
import { readWindowsFacts, windowsDiskOf, type WindowsFacts } from "../../platform/windows-facts.ts";
import type { Services } from "../../services.ts";
import { realOrGiven, type Surroundings } from "./guard.ts";
import { holds, type SyncedRoot } from "./protection.ts";

const mac = process.platform === "darwin";
// A cloud drive with no connection can hang.
const answerMs = 25_000;
const freshMs = 60_000;
// A program that did not run for a week does not keep anything online.
const rememberMs = 7 * 24 * 60 * 60_000;

// The folders of each program when Agent Hub last saw it run. At a sign-in the program often starts
// after Agent Hub, and its agents must not look unprotected until then.
export const CloudMemory = z.partialRecord(
  z.enum(cloudPrograms),
  z.object({ paths: z.array(z.string()), seenAt: z.string() }),
);
export type CloudMemory = z.infer<typeof CloudMemory>;

export function remember(memory: CloudMemory, report: CloudReport, now: Date): CloudMemory {
  const next: CloudMemory = {};
  for (const program of cloudPrograms) {
    const paths = report[program];
    const last = memory[program];
    if (paths === undefined) continue;
    if (paths !== null) {
      if (paths.length > 0) next[program] = { paths: [...paths], seenAt: now.toISOString() };
    } else if (last !== undefined && now.getTime() - Date.parse(last.seenAt) < rememberMs)
      next[program] = last;
  }
  return next;
}

async function inTime<T>(work: Promise<T>): Promise<T> {
  const late = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    late.reject(new Error("The computer did not answer in time."));
  }, answerMs);
  try {
    return await Promise.race([work, late.promise]);
  } finally {
    clearTimeout(timer);
  }
}

// Keeps an answer for a minute, and one question for all who ask meanwhile. A failure is not kept.
function remembered<T>(ask: () => Promise<T>): () => Promise<T> {
  let kept: { readonly at: number; readonly answer: Promise<T> } | null = null;
  return () => {
    if (kept !== null && Date.now() - kept.at < freshMs) return kept.answer;
    const mine = { at: Date.now(), answer: ask() };
    kept = mine;
    mine.answer.catch(() => {
      if (kept === mine) kept = null;
    });
    return mine.answer;
  };
}

const realRoots = (roots: readonly SyncedRoot[]): Promise<SyncedRoot[]> =>
  Promise.all(roots.map(async ({ program, path }) => ({ program, path: await realOrGiven(path) })));

function realSurroundings(services: Services): Surroundings {
  const facts = remembered((): Promise<WindowsFacts | null> =>
    process.platform === "win32" ? readWindowsFacts() : Promise.resolve(null),
  );
  const store = services.store("backups.clouds", CloudMemory, (): CloudMemory => ({}));
  const report = async (): Promise<CloudReport> => {
    const known = await facts();
    if (known !== null) return windowsClouds(services.env, known);
    return mac ? macClouds() : linuxClouds();
  };
  const unknown: CloudReport = {
    "google-drive": null,
    onedrive: null,
    dropbox: null,
    ...(mac ? { icloud: null } : {}),
  };
  const synced = remembered(async () => {
    const now = await inTime(report()).catch(() => unknown);
    const memory = await store.update((last) => remember(last, now, services.now()));
    return realRoots(
      cloudPrograms.flatMap((program) => (memory[program]?.paths ?? []).map((path) => ({ program, path }))),
    );
  });
  return {
    synced,
    diskOf: async (path) => {
      const known = await facts();
      if (known !== null) return windowsDiskOf(path, known);
      return mac ? macDiskOf(path) : linuxDiskOf(path);
    },
  };
}

// The invented computer of the demo: two cloud folders, and one more disk.
function demoSurroundings(services: Services): Surroundings {
  const computer = join(services.main.paths.home, "Computer");
  const disk = join(computer, "Backup disk");
  const roots: readonly SyncedRoot[] = [
    { program: "google-drive", path: join(computer, "Google Drive") },
    { program: "onedrive", path: join(computer, "OneDrive") },
  ];
  return {
    synced: () => realRoots(roots),
    diskOf: async (path) =>
      holds(await realOrGiven(disk), path, process.platform === "win32") ? "backup" : "main",
  };
}

// With the fake engine, the demo and the tests never ask about the real computer.
export const surroundingsOf = (services: Services): Surroundings =>
  services.engines.fake ? demoSurroundings(services) : realSurroundings(services);
