// Lists and gives the files of an agent, only inside its folder (`inside.ts` keeps them there).
import { readdir, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileErrors, fileTypeOf, type FileEntry, type FileListing } from "../../../shared/agent-files.ts";
import { HttpError } from "../../http/router.ts";
import { realInside } from "./inside.ts";

// The answer for any path that is outside the folder, missing, or of the wrong kind. One answer for
// all, so a request learns nothing about what lies outside.
const notFound = (): HttpError => new HttpError(404, fileErrors[0]);

const joinPath = (folder: string, name: string): string => (folder === "" ? name : `${folder}/${name}`);

// The folder at `path` inside the agent's folder, sorted with folders first. Hidden names are left out.
export async function listFiles(root: string, path: string): Promise<FileListing> {
  const folder = await realInside(root, path);
  if (folder === null) throw notFound();
  const clean = path.replace(/\/+$/, "").replace(/^(\.\/)+/, "");
  let names: string[];
  try {
    names = await readdir(folder);
  } catch {
    throw notFound();
  }
  const found = await Promise.all(
    names
      .filter((name) => !name.startsWith("."))
      .map(async (name): Promise<FileEntry | null> => {
        const relative = joinPath(clean, name);
        if ((await realInside(root, relative)) === null) return null;
        try {
          const info = await stat(join(folder, name));
          const kind = info.isDirectory() ? "folder" : "file";
          return {
            name,
            path: relative,
            kind,
            type: kind === "folder" ? "other" : fileTypeOf(name),
            size: kind === "folder" ? 0 : info.size,
            modifiedAt: info.mtime.toISOString(),
          };
        } catch {
          return null;
        }
      }),
  );
  const entries = found
    .filter((entry) => entry !== null)
    .sort((a, b) =>
      a.kind === b.kind
        ? a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true })
        : a.kind === "folder"
          ? -1
          : 1,
    );
  return { path: clean, entries };
}

// The file at `path` inside the agent's folder. A download comes as an attachment with its own name.
// Every file but a PDF comes sandboxed: an HTML file that an agent made cannot run code in Agent Hub's page.
export async function fileResponse(root: string, path: string, download: boolean): Promise<Response> {
  const full = await realInside(root, path);
  if (full === null) throw notFound();
  const file = Bun.file(full);
  try {
    if (!(await stat(full)).isFile()) throw notFound();
  } catch {
    throw notFound();
  }
  const name = basename(full);
  const type = fileTypeOf(name);
  const contentType =
    type === "markdown" || type === "text" || type === "html"
      ? "text/plain; charset=utf-8"
      : file.type || "application/octet-stream";
  const disposition = `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(name)}`;
  return new Response(file, {
    headers: {
      "content-type": contentType,
      "content-disposition": disposition,
      // A PDF runs no script in the page, and the browser's PDF viewer does not load in a sandbox.
      ...(type === "pdf" ? {} : { "content-security-policy": "sandbox" }),
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
}
