// What stays of the backups when the person removes a profile. The copies in the places of the person stay
// there. The daily copies on this computer are in the data home, which goes, so they move to Documents,
// where a restore can read them.
import { cp, mkdir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { backupFolderName } from "../../../shared/protection.ts";
import type { Services } from "../../services.ts";
import { usualParent } from "../agents/index.ts";
import { rootOf } from "./place.ts";
import { fullPath } from "./scan.ts";
import { computerStored } from "./settings.ts";

export async function keepDailyCopies(services: Services): Promise<void> {
  const from = rootOf(computerStored(services).path);
  if ((await readdir(fullPath(from)).catch(() => [])).every((name) => name.startsWith("."))) return;
  const parent = await usualParent(services);
  await mkdir(parent, { recursive: true });
  for (let count = 1; ; count += 1) {
    const to = join(parent, count === 1 ? backupFolderName : `${backupFolderName} (${String(count)})`);
    if ((await stat(fullPath(to)).catch(() => null)) !== null) continue;
    await cp(fullPath(from), fullPath(to), { recursive: true });
    return;
  }
}
