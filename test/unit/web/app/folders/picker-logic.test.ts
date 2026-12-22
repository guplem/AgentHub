import { describe, expect, test } from "bun:test";
import { ApiRequestError } from "../../../../../src/web/app/api.ts";
import {
  errorKey,
  folderAbove,
  isFolderMissing,
  listingPath,
  selectedPlace,
} from "../../../../../src/web/app/folders/picker-logic.ts";

const places = [
  { kind: "home", path: "/home/ana", name: "" },
  { kind: "documents", path: "/home/ana/Documents", name: "" },
  { kind: "drive", path: "C:\\", name: "C:" },
] as const;

describe("selectedPlace", () => {
  test("matches the current folder", () => {
    expect(selectedPlace(places, "/home/ana/Documents")?.kind).toBe("documents");
    expect(selectedPlace(places, "/home/ana/Documents/")?.kind).toBe("documents");
  });
  test("matches a drive top without case", () => {
    expect(selectedPlace(places, "c:\\")?.name).toBe("C:");
    expect(selectedPlace(places, "C:/")?.name).toBe("C:");
  });
  test("is null inside a place", () => {
    expect(selectedPlace(places, "/home/ana/Documents/Class")).toBeNull();
  });
});

describe("errorKey", () => {
  test("maps each reason", () => {
    expect(errorKey(new ApiRequestError(400, "bad-name"))).toBe("error-bad-name");
    expect(errorKey(new ApiRequestError(409, "already-exists"))).toBe("error-already-exists");
    expect(errorKey(new ApiRequestError(404, "folder-missing"))).toBe("error-folder-missing");
  });
  test("falls back for the unknown", () => {
    expect(errorKey(new ApiRequestError(500, "boom"))).toBe("error-other");
    expect(errorKey(new Error("x"))).toBe("error-other");
  });
  test("finds a missing folder", () => {
    expect(isFolderMissing(new ApiRequestError(404, "folder-missing"))).toBe(true);
    expect(isFolderMissing(new ApiRequestError(403, "cannot-read"))).toBe(false);
  });
});

describe("listingPath", () => {
  test("encodes the path", () => {
    expect(listingPath(null)).toBe("/api/folders");
    expect(listingPath("/a b/ç")).toBe("/api/folders?path=%2Fa%20b%2F%C3%A7");
  });
});

test("only the start of the way offers the folder above it, when no place leads there", () => {
  // The other disks of Linux are higher than the home folder.
  expect(folderAbove({ parent: "/home", places }, 1)).toBe("/home");
  // The home folder has its own button.
  expect(folderAbove({ parent: "/home/ana", places }, 1)).toBeNull();
  expect(folderAbove({ parent: "/home/ana/Documents", places }, 2)).toBeNull();
  expect(folderAbove({ parent: null, places }, 1)).toBeNull();
});
