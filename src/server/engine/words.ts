// Short words about what an engine does, for a person.
import { posix, win32 } from "node:path";
import { isInside } from "./permissions.ts";

export interface FolderView {
  readonly folder: string;
  readonly platform: NodeJS.Platform;
}

export function short(value: string, limit = 120): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > limit ? `${line.slice(0, limit - 1)}…` : line;
}

// A path as a person knows it: from the agent's folder when it is inside.
export function shownPath(path: string, options: FolderView): string {
  if (!isInside(options.folder, path, options.platform)) return path;
  const paths = options.platform === "win32" ? win32 : posix;
  return paths.relative(options.folder, paths.resolve(options.folder, path)) || path;
}
