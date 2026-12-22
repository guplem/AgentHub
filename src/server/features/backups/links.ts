// Looks for a link that leads out of a cloud folder. What it points to is a part of the agent, but the
// cloud program does not send it, so such an agent needs a full copy like any other.
import { readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { SyncProgram } from "../../../shared/protection.ts";
import { isEnvironmentPart, isJunkFolder } from "./junk.ts";
import { codeOf } from "./problems.ts";
import { neverInICloud } from "./protection.ts";
import { fullPath, realOf, within } from "./scan.ts";

// The scan of a copy follows every link, so this does too, also behind a link that stays in the cloud
// folder. A folder that cannot be read may hide one, so it counts as a link out, and so does what iCloud
// leaves out (`neverInICloud`).
export async function hasLinkOut(folder: string, root: string, program: SyncProgram): Promise<boolean> {
  const seen = new Set<string>();
  const visit = async (path: string): Promise<boolean> => {
    if (seen.has(path)) return false;
    seen.add(path);
    const entries = await readdir(fullPath(path), { withFileTypes: true }).catch((error: unknown) =>
      // An agent that is gone has no links. Its copy says that it is missing.
      codeOf(error) === "ENOENT" ? [] : null,
    );
    if (entries === null) return true;
    const names = entries.map((entry) => entry.name);
    for (const entry of entries) {
      if (isJunkFolder(entry.name) || isEnvironmentPart(entry.name, names)) continue;
      if (program === "icloud" && neverInICloud(entry.name)) return true;
      const inside = join(path, entry.name);
      // On Windows a junction is a link too.
      if (entry.isSymbolicLink()) {
        const real = await realOf(inside).catch(() => null);
        if (real === null || !within(root, real)) return true;
        const way = relative(root, real).split(sep);
        if (program === "icloud" && way.some(neverInICloud)) return true;
        const found = await stat(fullPath(real)).catch(() => null);
        if (found === null || (found.isDirectory() && (await visit(real)))) return true;
      } else if (entry.isDirectory() && (await visit(inside))) return true;
    }
    return false;
  };
  return visit(folder);
}
