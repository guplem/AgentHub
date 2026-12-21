// Example backups for `bun run demo`: a second disk with a live copy and a week of daily copies.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Services } from "../../services.ts";
import { agentsOf } from "../agents/index.ts";
import { copyLive, dayOf, historyFile, liveFolder, openPlace, rootOf } from "./place.ts";
import { addPlaceToStore } from "./settings.ts";
import { scanFolder } from "./scan.ts";
import { zipFolder } from "./zip.ts";

export async function seedDemoBackups(services: Services): Promise<void> {
  const place = join(services.paths.home, "Computer", "Backup disk");
  await mkdir(place, { recursive: true });
  await openPlace(place, false);
  const now = services.now();
  for (const agent of await agentsOf(services).list()) {
    if (!agent.backup) continue;
    const { folder } = await copyLive(place, agent, await scanFolder(agent.folder), now);
    for (const daysAgo of [1, 2, 4, 5]) {
      const day = new Date(now);
      day.setDate(day.getDate() - daysAgo);
      const file = historyFile(rootOf(place), folder, dayOf(day));
      await mkdir(dirname(file), { recursive: true });
      await zipFolder(liveFolder(rootOf(place), folder), file);
    }
  }
  await addPlaceToStore(services, place);
}
