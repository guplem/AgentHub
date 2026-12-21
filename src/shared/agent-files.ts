import { z } from "zod";

// How the page shows a file: rendered Markdown, plain text, an image, a PDF, a web page as text, or
// a download for the rest (spreadsheets and others).
export const FileType = z.enum(["markdown", "text", "image", "pdf", "html", "other"]);
export type FileType = z.infer<typeof FileType>;

const types: Readonly<Record<string, FileType>> = {
  md: "markdown",
  markdown: "markdown",
  txt: "text",
  csv: "text",
  json: "text",
  log: "text",
  yaml: "text",
  yml: "text",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  pdf: "pdf",
  html: "html",
  htm: "html",
};

export function fileTypeOf(name: string): FileType {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "other" : (types[name.slice(dot + 1).toLowerCase()] ?? "other");
}

export const FileEntry = z.object({
  name: z.string(),
  // The path inside the agent's folder, with forward slashes.
  path: z.string(),
  kind: z.enum(["folder", "file"]),
  type: FileType,
  size: z.number().int().nonnegative(),
  modifiedAt: z.string(),
});
export type FileEntry = z.infer<typeof FileEntry>;

export const FileListing = z.object({
  // The folder listed, inside the agent's folder. "" for the top.
  path: z.string(),
  entries: z.array(FileEntry),
});
export type FileListing = z.infer<typeof FileListing>;

// The reason in an error answer of the files routes: the path is outside the folder, missing, or of
// the wrong kind. An unknown agent answers `not-found` (see `agentErrors`).
export const fileErrors = ["file-not-found"] as const;

// The address of a file of an agent, to show it in the page or to download it.
export function fileUrl(agentId: string, path: string, download = false): string {
  const query = new URLSearchParams({ path });
  if (download) query.set("download", "1");
  return `/api/agents/${encodeURIComponent(agentId)}/file?${query.toString()}`;
}
