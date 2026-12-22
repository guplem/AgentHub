// Looks for a link that leads out of a cloud folder. What it points to is a part of the agent, but the
// cloud program does not send it, so such an agent needs a full copy like any other.
import { readdir } from "node:fs/promises";
import { isEnvironmentPart, isJunkFolder } from "./junk.ts";
import { fullPath, realOf, within } from "./scan.ts";

export async function hasLinkOut(folder: string, root: string): Promise<boolean> {
  const visit = async (path: string): Promise<boolean> => {
    const entries = await readdir(fullPath(folder, path), { withFileTypes: true }).catch(() => []);
    const names = entries.map((entry) => entry.name);
    for (const entry of entries) {
      if (isJunkFolder(entry.name) || isEnvironmentPart(entry.name, names)) continue;
      const inside = path === "" ? entry.name : `${path}/${entry.name}`;
      // On Windows a junction is a link too.
      if (entry.isSymbolicLink()) {
        const real = await realOf(fullPath(folder, inside)).catch(() => null);
        if (real === null || !within(root, real)) return true;
      } else if (entry.isDirectory() && (await visit(inside))) return true;
    }
    return false;
  };
  return visit("");
}
