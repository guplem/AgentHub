import { expect, test } from "bun:test";
import type { BackupAgent, BackupPlace, BackupsView } from "../../../../../src/shared/backups.ts";
import type { FolderAbout, Protection } from "../../../../../src/shared/protection.ts";
import {
  agentKey,
  agoText,
  copyingNow,
  errorKey,
  folderKey,
  folderName,
  githubKey,
  homeKey,
  placeKey,
  programName,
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
    trying: false,
    lastCopyAt: "2026-12-21T11:00:00.000Z",
    lastChatsAt: null,
    online: null,
    home: false,
    needsPerson: false,
    complete: false,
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
    home: {
      path: "/a",
      protection: { by: "none", program: null, chatsHere: true },
      online: null,
      sameDisk: true,
    },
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

const by = (kind: Protection["by"]): Protection => ({
  by: kind,
  program: kind === "online" ? "onedrive" : null,
  chatsHere: false,
});

test("each agent says what protects it", () => {
  const agent = (kind: Protection["by"], change: Partial<BackupAgent> = {}): BackupAgent => ({
    id: "1",
    name: "Clase",
    color: "blue",
    icon: "bot",
    backup: true,
    lastCopyAt: "2026-12-21T11:00:00.000Z",
    problem: null,
    ownCopy: kind === "own-copy",
    protection: by(kind),
    skipped: [],
    ...change,
  });
  expect(agentKey(agent("online"))).toBe("agentOnlineCopied");
  expect(agentKey(agent("online", { lastCopyAt: null }))).toBe("agentOnline");
  expect(agentKey(agent("copied"))).toBe("agentCopied");
  expect(agentKey(agent("copied", { lastCopyAt: null }))).toBe("agentNever");
  expect(agentKey(agent("same-disk"))).toBe("agentSameDisk");
  // An old copy in a place that is gone from the list protects nothing.
  expect(agentKey(agent("none"))).toBe("agentNone");
  expect(agentKey(agent("own-copy", { lastCopyAt: null }))).toBeNull();
  expect(agentKey(agent("online", { problem: "missing" }))).toBe("agent-missing");
});

test("a place for agents of the same cloud, and the one on this computer, have their own words", () => {
  expect(placeKey(place({ home: true, online: "dropbox" }))).toBe("place-home");
  expect(placeKey(place({ home: true, online: "dropbox", problem: "full" }))).toBe("place-full");
  const away = place({ home: true, problem: "offline", lastCopyAt: null });
  expect(placeKey(away)).toBe("place-offline-never");
  expect(placeKey({ ...away, lastChatsAt: "2026-12-21T11:00:00.000Z" })).toBe("place-offline");
  expect(placeKey(place({ kind: "computer" }))).toBe("computer-ok");
  expect(placeKey(place({ kind: "computer", problem: "full" }))).toBe("computer-full");
  expect(placeKey(place({ kind: "computer", lastCopyAt: null }))).toBe("place-waiting");
  expect(programName("google-drive", "Otro programa")).toBe("Google Drive");
  expect(programName("other", "Otro programa")).toBe("Otro programa");
});

test("a folder without a backup says whether the backups are off", () => {
  const about = (kind: Protection["by"], enabled = true): FolderAbout => ({
    protection: by(kind),
    copies: [],
    enabled,
  });
  expect(folderKey(about("online"))).toBe("folder-online");
  expect(folderKey(about("own-copy", false))).toBe("folder-own");
  expect(folderKey(about("none"))).toBe("folder-none");
  expect(folderKey(about("none", false))).toBe("folder-off");
});

test("the home of the new agents never looks safer than it is", () => {
  const home = (kind: Protection["by"], sameDisk = true): Parameters<typeof homeKey>[0] => ({
    path: "/a",
    protection: by(kind),
    online: null,
    sameDisk,
  });
  expect(homeKey(home("copied"))).toBe("homeCopied");
  expect(homeKey(home("same-disk"))).toBe("homeSameDisk");
  expect(homeKey(home("none"))).toBe("homeHere");
  expect(homeKey(home("none", false))).toBe("homeDisk");
});
