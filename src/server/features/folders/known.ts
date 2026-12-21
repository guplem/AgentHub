// Finds the person's Documents, Desktop and Downloads folders, whatever their names: Windows and
// Linux give them in the language of the system (Documentos, Escriptori...), and OneDrive may move them.
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";

export interface KnownFolders {
  readonly documents: string | null;
  readonly desktop: string | null;
  readonly downloads: string | null;
}

const none: KnownFolders = { documents: null, desktop: null, downloads: null };

// Reads `~/.config/user-dirs.dirs` of a Linux desktop (Linux paths, so always with "/"): lines like XDG_DOCUMENTS_DIR="$HOME/Documentos".
export function parseUserDirs(text: string, home: string): KnownFolders {
  const read = (key: string): string | null => {
    const line = new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, "m").exec(text);
    const value = line?.[1];
    if (value === undefined || value === "" || value === "$HOME" || value === "$HOME/") return null;
    return value.startsWith("$HOME/")
      ? posix.join(home, value.slice(6))
      : value.startsWith("/")
        ? value
        : null;
  };
  return {
    documents: read("XDG_DOCUMENTS_DIR"),
    desktop: read("XDG_DESKTOP_DIR"),
    downloads: read("XDG_DOWNLOAD_DIR"),
  };
}

// Reads the answer of `reg query "HKCU\...\Explorer\Shell Folders"`: lines like
// "    Personal    REG_SZ    C:\Users\Ana\OneDrive\Documentos".
export function parseShellFolders(text: string): KnownFolders {
  const read = (name: string): string | null => {
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*(\S.*?)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/.exec(line);
      if (match !== null && match[1]?.toLowerCase() === name.toLowerCase()) return match[2] ?? null;
    }
    return null;
  };
  return {
    documents: read("Personal"),
    desktop: read("Desktop"),
    downloads: read("{374DE290-123F-4565-9164-39C4925E467B}"),
  };
}

async function windowsFolders(): Promise<KnownFolders> {
  try {
    const process = Bun.spawn(
      ["reg", "query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders"],
      { stdout: "pipe", stderr: "ignore" },
    );
    const text = await new Response(process.stdout).text();
    return (await process.exited) === 0 ? parseShellFolders(text) : none;
  } catch {
    return none;
  }
}

async function linuxFolders(home: string): Promise<KnownFolders> {
  try {
    return parseUserDirs(await readFile(join(home, ".config", "user-dirs.dirs"), "utf8"), home);
  } catch {
    return none;
  }
}

let cached: Promise<KnownFolders> | null = null;

// The folders the system names, read once. Null for each one the system does not name.
export function systemFolders(home: string): Promise<KnownFolders> {
  cached ??= process.platform === "win32" ? windowsFolders() : linuxFolders(home);
  return cached;
}
