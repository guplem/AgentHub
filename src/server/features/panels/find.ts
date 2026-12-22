// Finds the file that a panel asks for, always inside the agent's folder.
import { realpath } from "node:fs/promises";
import nodePath from "node:path";
import { realInside } from "../agents/index.ts";

const hidden = (part: string): boolean => part.startsWith(".");

// The name of the file in the rest of the address after the token, or null when the address tries
// something else. "" is the panel itself.
export function panelFileName(rest: string): string | null {
  const parts: string[] = [];
  for (const raw of rest.split("/")) {
    let part: string;
    try {
      part = decodeURIComponent(raw);
    } catch {
      return null;
    }
    // A name never holds a separator, also not one that the address hides ("%2f").
    if (/[/\\\0]/.test(part)) return null;
    parts.push(part);
  }
  const name = parts.join("/");
  return name === "" ? "index.html" : name;
}

// The real path of a file that the panel may read. On top of the checks of the files tab, a hidden
// file or folder stays out: it can hold a password (".env") or the settings of a program (".git").
// The check looks at the real path, so a link or a short Windows name does not hide it.
export async function panelFile(folder: string, name: string): Promise<string | null> {
  if (name.split("/").some(hidden)) return null;
  const found = await realInside(folder, name);
  if (found === null) return null;
  const root = await realpath(folder).catch(() => null);
  if (root === null) return null;
  return nodePath.relative(root, found).split(nodePath.sep).some(hidden) ? null : found;
}
