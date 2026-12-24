// The logic of the files tab, with no React: the kinds of things in an agent's folder, the icon and
// label of each file, and the addresses of the tab.
import { fileTypeOf, type FileEntry, type FileType } from "../../../../shared/agent-files.ts";
import type { AgentLayout } from "../../../../shared/agents.ts";
import type { IconName } from "../../../app/ui/index.ts";
import { skillLabel } from "../../../app/names.ts";
import { agentPath } from "../paths.ts";

// The parts of an agent that the tab names in plain words.
export type FileArea = "about" | "memory" | "skills" | "exports" | "panel";

export const areaIcons: Readonly<Record<FileArea, IconName>> = {
  about: "id-card",
  memory: "brain",
  skills: "sparkles",
  exports: "folder-open",
  panel: "panel",
};

export interface AreaItem {
  readonly area: Exclude<FileArea, "skills">;
  readonly path: string;
  readonly kind: "file" | "folder";
}

// The agent's information, memory, exports and panel, as the folder holds them.
export function areasOf(layout: AgentLayout): AreaItem[] {
  const items: AreaItem[] = [];
  if (layout.instructions !== null) {
    items.push({
      area: "about",
      path: layout.instructions === "agents" ? "AGENTS.md" : "CLAUDE.md",
      kind: "file",
    });
  }
  if (layout.memory !== null) items.push({ area: "memory", path: layout.memory, kind: "folder" });
  if (layout.exports !== null) items.push({ area: "exports", path: layout.exports, kind: "folder" });
  if (layout.panel) items.push({ area: "panel", path: "index.html", kind: "file" });
  return items;
}

// The part that a folder at the top of the agent's folder is, such as "exports", or null.
export function areaOfFolder(name: string, layout: AgentLayout): "memory" | "skills" | "exports" | null {
  if (name !== "" && name === layout.memory) return "memory";
  if (name !== "" && name === layout.exports) return "exports";
  return name === "skills" ? "skills" : null;
}

// A part of the agent that the person changes through a chat. Null for any other file.
export type Change =
  { readonly part: "about" | "memory" | "panel" } | { readonly part: "skills"; readonly name: string };

export function changeOf(path: string, layout: AgentLayout): Change | null {
  if (path === "AGENTS.md" || path === "CLAUDE.md") return { part: "about" };
  if (path === "index.html" && layout.panel) return { part: "panel" };
  const skill = layout.skills.find((each) => each.path === path);
  if (skill !== undefined) return { part: "skills", name: skillLabel(skill.name) };
  const { memory } = layout;
  return memory !== null && (path === memory || path.startsWith(`${memory}/`)) ? { part: "memory" } : null;
}

// True for a name at the top of the folder that the tab shows in its own part already.
export function shownInArea(name: string, layout: AgentLayout): boolean {
  if (name === "AGENTS.md" || name === "CLAUDE.md" || name === "skills") return true;
  if (name === layout.memory || name === layout.exports) return true;
  return name === "index.html" && layout.panel;
}

export type FileKind = "document" | "text" | "picture" | "pdf" | "page" | "sheet" | "other" | "folder";

const sheets = new Set(["xlsx", "xls", "ods", "csv", "numbers"]);

export function fileKind(entry: Pick<FileEntry, "name" | "kind" | "type">): FileKind {
  if (entry.kind === "folder") return "folder";
  const extension = entry.name.slice(entry.name.lastIndexOf(".") + 1).toLowerCase();
  if (sheets.has(extension)) return "sheet";
  const byType: Readonly<Record<FileType, FileKind>> = {
    markdown: "document",
    text: "text",
    image: "picture",
    pdf: "pdf",
    html: "page",
    other: "other",
  };
  return byType[entry.type];
}

export const kindIcons: Readonly<Record<FileKind, IconName>> = {
  document: "file",
  text: "file",
  picture: "image",
  pdf: "file",
  page: "file-code",
  sheet: "sheet",
  other: "file",
  folder: "folder",
};

// A path of the folder as an address part: each name encoded, joined by "/".
export function encodePath(path: string): string {
  return path
    .split("/")
    .filter((part) => part !== "")
    .map(encodeURIComponent)
    .join("/");
}

// The name of a note of the agent without the technical part: "class-notes.md" reads as "Class notes".
// Other files keep their name, because the person knows them by it.
export function plainName(name: string): string {
  const note = /^(.+)\.(?:md|markdown|json|ya?ml|log)$/i.exec(name)?.[1];
  if (note === undefined) return name;
  const words = note.replace(/[-_]+/g, " ").trim();
  return words === "" ? name : words.charAt(0).toUpperCase() + words.slice(1);
}

// A name to show: one of the texts of the tab, or the name of the thing itself.
export type Shown = { readonly t: Exclude<FileArea, "panel"> } | { readonly name: string };

export interface Crumb {
  readonly shown: Shown;
  // The folder that it opens. Null for a part that has no folder to show, such as where another app
  // keeps its skills.
  readonly path: string | null;
}

// The same plain name for a file everywhere: "About this agent", "Correct exam", "Class notes".
export function shownName(path: string, layout: AgentLayout | null): Shown {
  if (path === "AGENTS.md" || path === "CLAUDE.md") return { t: "about" };
  const skill = layout?.skills.find((each) => each.path === path);
  if (skill !== undefined) return { name: skillLabel(skill.name) };
  const [name = path, folder] = path.split("/").reverse();
  // A skill that the agent has just made is not in the list yet: its folder has the name.
  return { name: name === "SKILL.md" && folder !== undefined ? skillLabel(folder) : plainName(name) };
}

// The way from the top of the files to a place, without the place itself.
export function crumbsOf(path: string, layout: AgentLayout | null): Crumb[] {
  const parts = path.split("/");
  // The skills stand in the first page of the tab, so there is no folder to open.
  if (layout?.skills.some((skill) => skill.path === path) === true)
    return [{ shown: { t: "skills" }, path: null }];
  return parts.slice(0, -1).map((_, index) => {
    const at = parts.slice(0, index + 1).join("/");
    return { shown: folderName(at, layout), path: at };
  });
}

// The name of a folder: its part of the agent, such as "Made for you", or the skill that it holds.
export function folderName(path: string, layout: AgentLayout | null): Shown {
  const parts = path.split("/");
  const area = layout === null ? null : areaOfFolder(parts[0] ?? "", layout);
  const name = parts.at(-1) ?? path;
  if (area !== null && parts.length === 1) return { t: area };
  return { name: area === "skills" && parts.length === 2 ? skillLabel(name) : name };
}

export type FilesRoute =
  | { readonly kind: "overview" }
  | { readonly kind: "folder"; readonly path: string }
  | { readonly kind: "file"; readonly path: string };

// Reads the address after the tab: "/" the overview, "/in/<path>" a folder, "/view/<path>" a file.
export function readFilesRoute(rest: string): FilesRoute {
  const [, mode = "", ...parts] = rest.split("/");
  let path: string;
  try {
    path = parts
      .filter((part) => part !== "")
      .map(decodeURIComponent)
      .join("/");
  } catch {
    return { kind: "overview" };
  }
  if (path === "") return { kind: "overview" };
  if (mode === "in") return { kind: "folder", path };
  if (mode === "view") return { kind: "file", path };
  return { kind: "overview" };
}

export function filesRest(route: FilesRoute): string {
  if (route.kind === "overview") return "";
  return `/${route.kind === "folder" ? "in" : "view"}/${encodePath(route.path)}`;
}

// The address of a place in the files tab of an agent.
export function filesPath(agent: { readonly id: string }, route: FilesRoute): string {
  return `${agentPath(agent.id, "files")}${filesRest(route)}`;
}

// The address that opens one file of an agent, for other features.
export const filePath = (agent: { readonly id: string }, path: string): string =>
  filesPath(agent, { kind: "file", path });

// The icon of a file, by its name, for other features.
export const fileIcon = (name: string): IconName =>
  kindIcons[fileKind({ name, kind: "file", type: fileTypeOf(name) })];

// The file that a relative link in a Markdown file points at, inside the agent's folder, or null.
// "../memory/notes.md" from "exports/plan.md" gives "memory/notes.md". A link that climbs out gives null.
export function linkedPath(from: string, href: string): string | null {
  const target = href.split("#")[0]?.split("?")[0] ?? "";
  if (target === "" || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/")) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(target);
  } catch {
    return null;
  }
  const parts = from.split("/").slice(0, -1);
  for (const part of decoded.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.length === 0 ? null : parts.join("/");
}
