import type { FolderPlace } from "../../../shared/folders.ts";

export type PlaceNames = Readonly<Record<Exclude<FolderPlace["kind"], "drive">, string>>;

export const onMac = (path: string): boolean => /^\/(?:Users|Volumes)\//.test(path);

const slashes = (path: string): string => path.replaceAll("\\", "/").replace(/\/+$/, "");
const partsOf = (path: string): string[] => path.split(/[\\/]/).filter((part) => part !== "");

// Where a folder is, as a person says it: "Documents", "Agents", "Class helper". It starts at the
// nearest folder that the person knows by name, in their language. A folder outside all of them
// shows each part of its path.
export const friendlyPath = (path: string, places: readonly FolderPlace[], names: PlaceNames): string[] =>
  waySteps(path, places, names).map((step) => step.name);

export interface WayStep {
  readonly name: string;
  // The folder that this part opens. Null for a part that is no folder, such as the name of a computer.
  readonly path: string | null;
}

// The same words, each with the folder that it stands for.
export function waySteps(path: string, places: readonly FolderPlace[], names: PlaceNames): WayStep[] {
  const clean = slashes(path);
  // Windows paths compare without case. A Mac does the same, and its
  // paths start at these two folders. On Linux two names that differ only in case are two folders.
  const windows = /^[a-z]:/i.test(clean) || path.startsWith("\\\\");
  const key = (value: string): string => (windows || onMac(path) ? value.toLowerCase() : value);
  const nearest = places
    .map((place) => ({ place, root: slashes(place.path) }))
    .filter(({ root }) => root !== "" && key(`${clean}/`).startsWith(key(`${root}/`)))
    .sort((a, b) => b.root.length - a.root.length)[0];
  const separator = windows ? "\\" : "/";
  // The parts after `start`, each with its whole path.
  const from = (start: string, rest: readonly string[]): WayStep[] =>
    rest.map((name, index) => ({ name, path: start + rest.slice(0, index + 1).join(separator) }));
  if (nearest === undefined) {
    if (path.startsWith("\\\\"))
      return from("\\\\", partsOf(path)).map((step, index) => (index === 0 ? { ...step, path: null } : step));
    // "Z:" alone is no whole path of Windows: its top is "Z:\\".
    return from(windows ? "" : "/", partsOf(path)).map((step) =>
      /^[a-z]:$/i.test(step.path ?? "") ? { ...step, path: `${step.path ?? ""}\\` } : step,
    );
  }
  const { place, root } = nearest;
  const start = place.path.replace(/[\\/]+$/, "") + separator;
  return [
    { name: place.kind === "drive" ? place.name : names[place.kind], path: place.path },
    ...from(start, partsOf(clean.slice(root.length))),
  ];
}

export const wayText = (parts: readonly string[]): string => parts.join(" › ");
