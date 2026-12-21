// Keeps every file path that the page sends inside the agent's folder. The page names a file by its
// path relative to the folder, with forward slashes. Anything that could leave the folder is refused:
// `..`, an absolute path, a drive letter, a Windows share or device, a name with `:` on Windows, and
// a link that points out.
import nodePath from "node:path";
import { realpath } from "node:fs/promises";

type PathApi = typeof nodePath.posix;

// Names that Windows opens as a device instead of a file, also with an extension ("aux.txt").
const windowsDevice = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;

// The absolute path of `relative` inside `root`, or null when it would leave `root`. Pure: it reads
// no disk. `api` lets the tests check the Windows rules on Linux.
export function insidePath(root: string, relative: string, api: PathApi = nodePath): string | null {
  const windows = api.sep === "\\";
  if (relative.includes("\0")) return null;
  // On Linux a backslash and a colon are ordinary letters of a file name.
  const clean = windows ? relative.replaceAll("\\", "/") : relative;
  if (clean.startsWith("/") || /^[a-zA-Z]:/.test(clean)) return null;
  const parts = clean.split("/").filter((part) => part !== "" && part !== ".");
  if (parts.includes("..")) return null;
  if (windows && parts.some((part) => part.includes(":") || windowsDevice.test(part.trimEnd()))) return null;
  const full = api.join(root, ...parts);
  const back = api.relative(root, full);
  if (back === ".." || back.startsWith(`..${api.sep}`) || api.isAbsolute(back)) return null;
  return full;
}

function within(root: string, path: string): boolean {
  const back = nodePath.relative(root, path);
  return (
    back === "" || (!back.startsWith(`..${nodePath.sep}`) && back !== ".." && !nodePath.isAbsolute(back))
  );
}

// Like `insidePath`, and also follows links on the disk: a link inside the folder that points out of
// it is refused. Gives the real path to open, or null when the path leaves the folder or does not exist.
export async function realInside(root: string, relative: string): Promise<string | null> {
  const full = insidePath(root, relative);
  if (full === null) return null;
  try {
    const [realRoot, realFull] = await Promise.all([realpath(root), realpath(full)]);
    return within(realRoot, realFull) ? realFull : null;
  } catch {
    return null;
  }
}
