// What a backup leaves out: things that a program makes again by itself, and never a person's own
// file. `.git` stays out too: a copy taken while git works can be broken, its many small files are
// slow in a folder that another program syncs, and its settings can hold a password. The person's
// files themselves are always copied.
const junkFolders = new Set(["node_modules", "__pycache__", ".git"]);
// What a Python environment adds to the folder it is in. The person's own files can sit beside it.
const environmentNames = new Set(["pyvenv.cfg", "bin", "scripts", "lib", "lib64", "include"]);
const junkFiles = new Set([".ds_store", "thumbs.db", "desktop.ini", ".git"]);

export function isJunkFolder(name: string): boolean {
  return junkFolders.has(name.toLowerCase());
}

export function isJunkFile(name: string, platform: NodeJS.Platform = process.platform): boolean {
  // Office keeps a `~$name` file next to a document while it is open.
  if (junkFiles.has(name.toLowerCase()) || name.startsWith("~$")) return true;
  // What macOS adds beside a file on a disk that cannot hold its extra details.
  return platform === "darwin" && name.startsWith("._");
}

// True for a part of a Python environment, in a folder that holds these names.
export function isEnvironmentPart(name: string, beside: readonly string[]): boolean {
  return beside.includes("pyvenv.cfg") && environmentNames.has(name.toLowerCase());
}

// True when a path that changed, relative to the agent's folder, lies in something left out.
export function isJunkPath(path: string): boolean {
  const parts = path.split(/[\\/]/);
  return parts.some((part) => isJunkFolder(part)) || isJunkFile(parts.at(-1) ?? "");
}
