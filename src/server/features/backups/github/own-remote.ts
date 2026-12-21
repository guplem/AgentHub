// Finds out whether an agent's folder already is a git repository with its own copy somewhere else.
// Agent Hub never touches such a repository.
import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fullPath } from "../scan.ts";

// The settings file of the repository in `folder`. In a linked work tree, `.git` is a file that names
// the real place.
async function configOf(folder: string): Promise<string | null> {
  const git = join(folder, ".git");
  const found = await stat(fullPath(git)).catch(() => null);
  if (found === null) return null;
  const read = (path: string): Promise<string | null> => readFile(fullPath(path), "utf8").catch(() => null);
  if (found.isDirectory()) return read(join(git, "config"));
  const target = /^gitdir:\s*(.+)$/m.exec((await read(git)) ?? "")?.[1]?.trim();
  if (target === undefined) return null;
  const place = resolve(folder, target);
  const common = (await read(join(place, "commondir")))?.trim();
  return read(join(common === undefined ? place : resolve(place, common), "config"));
}

export async function hasOwnRemote(folder: string): Promise<boolean> {
  const config = await configOf(folder);
  return config !== null && /^\s*\[remote "[^"]+"\][^[]*?^\s*url\s*=\s*\S/ms.test(config);
}
