// Asks this computer which folders a cloud program keeps online, and which disk holds a path.
import { join } from "node:path";
import { cloudFolders } from "../../platform/cloud-folders.ts";
import { linuxDiskOf } from "../../platform/mounts.ts";
import { readWindowsFacts, windowsDiskOf, type WindowsFacts } from "../../platform/windows-facts.ts";
import type { Services } from "../../services.ts";
import { realOrGiven, type Surroundings } from "./guard.ts";
import { holds, type SyncedRoot } from "./protection.ts";

// A cloud drive with no connection can hang.
const answerMs = 25_000;
const freshMs = 60_000;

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
  const synced = remembered(async () => inTime(cloudFolders(services.env, await facts()).then(realRoots)));
  return {
    synced,
    diskOf: async (path) => {
      const known = await facts();
      return known === null ? linuxDiskOf(path) : windowsDiskOf(path, known);
    },
  };
}

// The invented computer of the demo: two cloud folders, and one more disk.
function demoSurroundings(services: Services): Surroundings {
  const computer = join(services.paths.home, "Computer");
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
