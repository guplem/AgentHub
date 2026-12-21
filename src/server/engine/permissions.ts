// The permissions policy that every engine shares, as pure functions. Inside its own folder an
// agent acts without asking. Outside it, the engine asks through `requestApproval`, unless the
// agent has full trust or the person chose "Do not ask again" for that kind of action. Flow
// matters more than security here: these rules keep a person informed, they are not a sandbox.
import { posix, win32 } from "node:path";
import type { ActionKind } from "../../shared/engine-events.ts";

export type Platform = NodeJS.Platform;

function pathsOf(platform: Platform): typeof posix {
  return platform === "win32" ? win32 : posix;
}

// True when `target` is the folder or inside it. A relative target counts from the folder.
// Windows compares without case and with either slash.
export function isInside(folder: string, target: string, platform: Platform = process.platform): boolean {
  const paths = pathsOf(platform);
  const fold = (path: string): string => (platform === "win32" ? path.toLowerCase() : path);
  const root = fold(paths.resolve(folder));
  const full = fold(paths.resolve(folder, target));
  const between = paths.relative(root, full);
  const climbs = between === ".." || between.startsWith(`..${paths.sep}`);
  return between === "" || (!climbs && !paths.isAbsolute(between));
}

// A path in a command: absolute, from the home folder, or one that climbs with `..`.
const pathToken = /(?:^|[\s"'=(])((?:[A-Za-z]:[\\/]|[\\/]|~[\\/]?|\.\.(?:[\\/]|$))[^\s"'|;&<>)]*)/g;

// True when no path in the command points outside the folder. A command that names no path
// works in the agent's folder, where the engine starts it. A home path (`~`) is always outside.
export function commandStaysInside(
  folder: string,
  command: string,
  platform: Platform = process.platform,
): boolean {
  for (const match of command.matchAll(pathToken)) {
    const path = match[1] ?? "";
    if (path.startsWith("~")) return false;
    // A lone slash is a flag on Windows (`dir /s`), and an operator such as `/` in arithmetic.
    if (path === "/" || path === "\\" || (platform === "win32" && /^\/[A-Za-z?]{1,3}$/.test(path))) continue;
    if (!isInside(folder, path, platform)) return false;
  }
  return true;
}

export interface PermissionAgent {
  // The agent's "full trust" switch: nothing asks, also outside the folder.
  readonly fullTrust: boolean;
}

// Whether the core asks the person about one action outside the folder: never with full trust or
// a remembered "Do not ask again" for that kind.
export function decideApproval(
  agent: PermissionAgent,
  remembered: readonly ActionKind[],
  kind: ActionKind,
): "allow" | "ask" {
  if (agent.fullTrust) return "allow";
  return remembered.includes(kind) ? "allow" : "ask";
}
