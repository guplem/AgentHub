import { folderErrors, type FolderError, type FolderPlace } from "../../../shared/folders.ts";
import { ApiRequestError } from "../api.ts";

// The place that shows as selected: the one whose path is the current folder. A drive also matches
// when the folder is its top. Paths compare without case and without a trailing slash, as Windows does.
function same(a: string, b: string): boolean {
  const clean = (path: string): string => {
    const trimmed = path.replace(/[\\/]+$/, "");
    return (trimmed === "" ? path : trimmed).replaceAll("\\", "/").toLowerCase();
  };
  return clean(a) === clean(b);
}

export function selectedPlace(places: readonly FolderPlace[], current: string): FolderPlace | null {
  return places.find((place) => same(place.path, current)) ?? null;
}

export type PickerErrorKey =
  | "error-folder-missing"
  | "error-cannot-read"
  | "error-already-exists"
  | "error-bad-name"
  | "error-cannot-write"
  | "error-other";

const keys: Readonly<Record<FolderError, PickerErrorKey>> = {
  "folder-missing": "error-folder-missing",
  "cannot-read": "error-cannot-read",
  "already-exists": "error-already-exists",
  "bad-name": "error-bad-name",
  "cannot-write": "error-cannot-write",
};

export function folderErrorReason(message: string): FolderError | null {
  return folderErrors.find((reason) => reason === message) ?? null;
}

// The text key for a failed call. An unknown failure gets a general text.
export function errorKey(failure: unknown): PickerErrorKey {
  if (!(failure instanceof ApiRequestError)) return "error-other";
  const reason = folderErrorReason(failure.message);
  return reason === null ? "error-other" : keys[reason];
}

export function isFolderMissing(failure: unknown): boolean {
  return failure instanceof ApiRequestError && failure.message === "folder-missing";
}

export function listingPath(path: string | null): string {
  return path === null ? "/api/folders" : `/api/folders?path=${encodeURIComponent(path)}`;
}
