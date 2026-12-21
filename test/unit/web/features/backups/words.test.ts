import { expect, test } from "bun:test";
import type { BackupPlace, BackupsView } from "../../../../../src/shared/backups.ts";
import {
  agoText,
  copyingNow,
  errorKey,
  folderName,
  githubKey,
  placeKey,
} from "../../../../../src/web/features/backups/words.ts";

const now = Date.parse("2026-12-21T12:00:00.000Z");
const ago = (seconds: number, language = "en"): string =>
  agoText(new Date(now - seconds * 1000).toISOString(), now, language, "just now");

test("says how long ago something was, in the person's language", () => {
  expect(ago(20)).toBe("just now");
  expect(ago(-5)).toBe("just now");
  expect(ago(125)).toBe("2 minutes ago");
  expect(ago(125, "es")).toBe("hace 2 minutos");
  expect(ago(3 * 3600)).toBe("3 hours ago");
  expect(ago(30 * 3600)).toBe("yesterday");
  expect(ago(5 * 86_400)).toBe("5 days ago");
});

test("names a place by its folder, or its drive", () => {
  expect(folderName("C:\\Users\\Ana\\Mi disco")).toBe("Mi disco");
  expect(folderName("E:\\")).toBe("E:");
  expect(folderName("/media/ana/USB/")).toBe("USB");
  expect(folderName("/")).toBe("/");
});

function place(change: Partial<BackupPlace> = {}): BackupPlace {
  return {
    id: "1",
    kind: "folder",
    path: "/disk",
    link: null,
    problem: null,
    copying: null,
    waiting: false,
    lastCopyAt: "2026-12-21T11:00:00.000Z",
    ...change,
  };
}

test("each place says what it needs", () => {
  expect(placeKey(place())).toBe("place-ok");
  expect(placeKey(place({ lastCopyAt: null }))).toBe("place-waiting");
  expect(placeKey(place({ copying: { agent: "A", done: 1, total: 2 } }))).toBe("place-copying");
  // A check that found nothing to copy is not worth a word.
  expect(placeKey(place({ copying: { agent: "A", done: 0, total: 0 } }))).toBe("place-ok");
  expect(placeKey(place({ problem: "offline" }))).toBe("place-offline");
  expect(placeKey(place({ problem: "offline", lastCopyAt: null }))).toBe("place-offline-never");
  expect(placeKey(place({ problem: "full" }))).toBe("place-full");
});

test("shows the copy with the most left", () => {
  const view: BackupsView = {
    enabled: true,
    historyDays: 14,
    state: "copying",
    lastCopyAt: null,
    agents: [],
    places: [
      place({ copying: { agent: "A", done: 9, total: 10 } }),
      place({ copying: { agent: "B", done: 1, total: 10 } }),
      place(),
    ],
  };
  expect(copyingNow(view)?.agent).toBe("B");
  expect(copyingNow({ ...view, places: [place()] })).toBeNull();
});

test("an unknown error gets the general text", () => {
  expect(errorKey(new Error("holds-agent"))).toBe("error-holds-agent");
  expect(errorKey(new Error("HTTP 500"))).toBe("failed");
  expect(errorKey(null)).toBe("failed");
});

test("GitHub has its own words for its problems", () => {
  expect(githubKey(place({ problem: "changed" }))).toBeNull();
  expect(githubKey(place({ kind: "github" }))).toBeNull();
  expect(githubKey(place({ kind: "github", problem: "signed-out" }))).toBe("place-signed-out");
  expect(githubKey(place({ kind: "github", problem: "offline", lastCopyAt: null }))).toBe(
    "place-offline-never",
  );
  expect(githubKey(place({ kind: "github", problem: "full" }))).toBe("place-cannot-write");
});
