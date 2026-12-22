import type { FolderPlace } from "../../../shared/folders.ts";

export type PlaceNames = Readonly<Record<Exclude<FolderPlace["kind"], "drive">, string>>;

const slashes = (path: string): string => path.replaceAll("\\", "/").replace(/\/+$/, "");
const partsOf = (path: string): string[] => path.split(/[\\/]/).filter((part) => part !== "");

// Where a folder is, as a person says it: "Documents", "Agents", "Class helper". It starts at the
// nearest folder that the person knows by name, in their language. A folder outside all of them
// shows each part of its path.
export function friendlyPath(path: string, places: readonly FolderPlace[], names: PlaceNames): string[] {
  const clean = slashes(path);
  // Windows paths compare without case. On Linux two names that differ only in case are two folders.
  const windows = /^[a-z]:/i.test(clean) || path.startsWith("\\\\");
  const key = (value: string): string => (windows ? value.toLowerCase() : value);
  const nearest = places
    .map((place) => ({ place, root: slashes(place.path) }))
    .filter(({ root }) => root !== "" && key(`${clean}/`).startsWith(key(`${root}/`)))
    .sort((a, b) => b.root.length - a.root.length)[0];
  if (nearest === undefined) return partsOf(path);
  const { place, root } = nearest;
  return [place.kind === "drive" ? place.name : names[place.kind], ...partsOf(clean.slice(root.length))];
}

export const wayText = (parts: readonly string[]): string => parts.join(" › ");
