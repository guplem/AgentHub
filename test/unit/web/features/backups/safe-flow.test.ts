import { expect, test } from "bun:test";
import type { FolderLook } from "../../../../../src/shared/protection.ts";
import { safeKind, safeProgram, waitingIn } from "../../../../../src/web/features/backups/safe-flow.ts";

const look = (change: Partial<FolderLook> = {}): FolderLook => ({
  path: "/a",
  online: null,
  ask: false,
  sameDisk: true,
  home: "/a",
  living: [],
  copies: 0,
  ...change,
});

test("a cloud folder needs no question", () => {
  expect(safeKind(look({ online: "dropbox" }), undefined)).toBe("online");
  expect(safeProgram(look({ online: "dropbox" }), undefined)).toBe("dropbox");
});

test("a folder that nobody can tell asks, and the answer decides", () => {
  const unsure = look({ ask: true });
  expect(safeKind(unsure, undefined)).toBe("ask");
  expect(safeKind(unsure, true)).toBe("online");
  expect(safeProgram(unsure, true)).toBe("other");
  expect(safeKind(unsure, false)).toBe("same-disk");
  // The person takes back what they said before.
  expect(safeKind(look({ ask: true, online: "other" }), false)).toBe("same-disk");
});

test("another disk is a place for copies", () => {
  expect(safeKind(look({ sameDisk: false }), undefined)).toBe("other-disk");
});

test("offers the agents that live there first, then the copies, each once", () => {
  const agent = { folder: "/a/b", name: "B", color: "blue", icon: "bot" } as const;
  const both = look({ living: [agent], copies: 2 });
  expect(waitingIn(both, new Set())).toBe("agents");
  expect(waitingIn(both, new Set(["agents"]))).toBe("copies");
  expect(waitingIn(both, new Set(["agents", "copies"]))).toBeNull();
  expect(waitingIn(look(), new Set())).toBeNull();
});
