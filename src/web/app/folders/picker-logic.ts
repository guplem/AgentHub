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

// The folder above the start of the way, when no button for a place leads there: such as "/media" of
// Linux, which holds the other disks. Further down, the parts of the way lead up.
export function folderAbove(
  listing: { readonly parent: string | null; readonly places: readonly FolderPlace[] },
  wayLength: number,
): string | null {
  if (wayLength > 1 || listing.parent === null) return null;
  return selectedPlace(listing.places, listing.parent) === null ? listing.parent : null;
}

export type PickerErrorKey =
  | "error-folder-missing"
  | "error-cannot-read"
  | "error-not-allowed"
  | "error-already-exists"
  | "error-bad-name"
  | "error-cannot-write"
  | "error-other";

const keys: Readonly<Record<FolderError, PickerErrorKey>> = {
  "folder-missing": "error-folder-missing",
  "cannot-read": "error-cannot-read",
  "not-allowed": "error-not-allowed",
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
