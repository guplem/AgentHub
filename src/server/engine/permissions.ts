// The permissions policy that every engine shares, as pure functions. Inside its own folder an
// agent acts without asking. Outside it, the engine asks through `requestApproval`, unless the
// agent has full trust or the person chose "Do not ask again" for that kind of action. Flow
// matters more than security here: these rules keep a person informed, they are not a sandbox.
import { posix, win32 } from "node:path";
import type { ActionKind } from "../../shared/engine-events.ts";
import { nameKey } from "../platform/same-name.ts";

export type Platform = NodeJS.Platform;

function pathsOf(platform: Platform): typeof posix {
  return platform === "win32" ? win32 : posix;
}

// The home folder, and the other folders of the person that a system names with a variable, in any
// shell: `~`, `$HOME`, `${HOME}`, `$env:APPDATA`, `%USERPROFILE%`.
const personal =
  "HOME|HOMEPATH|HOMEDRIVE|USERPROFILE|APPDATA|LOCALAPPDATA|OneDrive(?:Consumer|Commercial)?|XDG_[A-Z_]+";
const homeStart = new RegExp(`^(?:~|\\$\\{?(?:env:)?(?:${personal})\\b|%(?:${personal})%)`, "i");

// `cd` with no folder goes to the home folder.
const goesHome = /(?:^|[;&|(\n])\s*cd\s*(?:$|[;&|)\n])/;

// True when `target` is the folder or inside it. A relative target counts from the folder.
// Windows and a Mac compare without case, and Windows takes either slash.
export function isInside(folder: string, target: string, platform: Platform = process.platform): boolean {
  // A home path names the person's own folder, never the agent's.
  if (homeStart.test(target)) return false;
  const paths = pathsOf(platform);
  const root = nameKey(paths.resolve(folder), platform);
  const full = nameKey(paths.resolve(folder, target), platform);
  const between = paths.relative(root, full);
  const climbs = between === ".." || between.startsWith(`..${paths.sep}`);
  return between === "" || (!climbs && !paths.isAbsolute(between));
}

// The words of a command line: quotes keep spaces in one word, and the shell's operators
// (`;`, `&`, `|`, `<`, `>`, parentheses) end a word, as the shell reads them.
function wordsOf(command: string): string[] {
  const words: string[] = [];
  let word = "";
  let quote: string | null = null;
  const end = (): void => {
    if (word !== "") words.push(word);
    word = "";
  };
  for (const character of command) {
    if (quote !== null) {
      if (character === quote) quote = null;
      else word += character;
    } else if (character === '"' || character === "'") quote = character;
    else if (/[\s;&|<>()]/.test(character)) end();
    else word += character;
  }
  end();
  return words;
}

const absoluteStart = /^(?:[A-Za-z]:[\\/]|[\\/])/;

// True when no path in the command points outside the folder. A command that names no path
// works in the agent's folder, where the engine starts it. A home path is always outside.
export function commandStaysInside(
  folder: string,
  command: string,
  platform: Platform = process.platform,
): boolean {
  // Between quotes, "cd" is a word like any other.
  if (goesHome.test(command.replace(/"[^"]*"|'[^']*'/g, "_"))) return false;
  for (const word of wordsOf(command)) {
    // `--out=/x` and `name=/x` name a path after the sign.
    for (const part of [word, ...word.split("=").slice(1)]) {
      if (homeStart.test(part)) return false;
      // A Windows flag, such as `dir /s` or `/?`, is not a path.
      if (platform === "win32" && /^\/[A-Za-z?]{1,3}$/.test(part)) continue;
      const climbs = part === ".." || /^\.\.[\\/]/.test(part) || /[\\/]\.\.(?:[\\/]|$)/.test(part);
      if ((absoluteStart.test(part) || climbs) && !isInside(folder, part, platform)) return false;
    }
  }
  return true;
}

// What one tool call does, in the shared words: whether it stays in the agent's folder (then it
// runs without asking), its kind outside it, and a short line a person understands.
export interface ToolAction {
  readonly inside: boolean;
  readonly kind: ActionKind;
  readonly summary: string;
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
