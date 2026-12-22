import { expect, test } from "bun:test";
import type { Agent } from "../../../../../src/shared/agents.ts";
import type { BackupState, BackupsView, PlaceProblem } from "../../../../../src/shared/backups.ts";
import type { Protection } from "../../../../../src/shared/protection.ts";
import { backupsView, type PlaceFacts } from "../../../../../src/server/features/backups/view.ts";

const now = new Date("2026-12-21T12:00:00.000Z");
const agent: Agent = {
  id: "1",
  name: "Clase",
  folder: "/a",
  color: "blue",
  icon: "bot",
  engine: null,
  trust: "ask",
  backup: true,
  createdAt: now.toISOString(),
};

function place(
  problem: PlaceProblem | null,
  copiedDaysAgo: number | null,
  more: Partial<PlaceFacts> = {},
): PlaceFacts {
  const at = copiedDaysAgo === null ? null : new Date(now.getTime() - copiedDaysAgo * 86_400_000);
  return {
    id: crypto.randomUUID(),
    kind: "folder",
    path: "/disk",
    link: null,
    problem,
    copying: null,
    waiting: false,
    trying: false,
    copies: at === null ? {} : { "1": at.toISOString() },
    chats: {},
    results: new Map(),
    online: null,
    role: () => "whole",
    elsewhere: () => true,
    ...more,
  };
}

const copied: Protection = { by: "copied", program: null, chatsHere: false };
const view = (places: readonly PlaceFacts[], protection = copied, agents = [agent]): BackupsView =>
  backupsView({
    enabled: true,
    historyDays: 14,
    agents,
    halfRestored: null,
    places,
    now,
    protection: () => protection,
    home: {
      path: "/a",
      protection: { by: "none", program: null, chatsHere: true },
      online: null,
      sameDisk: true,
    },
  });
const state = (...places: PlaceFacts[]): BackupState => view(places).state;

test("the state at a glance follows the place that needs the most", () => {
  expect(view([], { by: "none", program: null, chatsHere: true }).state).toBe("no-place");
  expect(state(place(null, 0))).toBe("safe");
  expect(state(place(null, 0), place("full", 0))).toBe("problem");
  expect(state(place(null, 0, { waiting: true }))).toBe("copying");
  expect(state(place(null, null))).toBe("copying");
});

test("a disk that is away is calm for a week, then it needs the person", () => {
  expect(state(place("offline", 2), place(null, 0))).toBe("offline");
  expect(state(place("offline", 8), place(null, 0))).toBe("problem");
  expect(state(place("offline", null))).toBe("problem");
});

test("the newest copy among the places counts for an agent", () => {
  const agents = [agent, { ...agent, id: "2", backup: false }];
  const seen = view([place(null, 3), place(null, 1)], copied, agents);
  expect(seen.agents[0]?.lastCopyAt).toBe("2026-12-20T12:00:00.000Z");
  expect(seen.agents[1]?.lastCopyAt).toBeNull();
  expect(seen.lastCopyAt).toBe("2026-12-20T12:00:00.000Z");
});

test("a file that no place takes needs the person, and one that another place has does not", () => {
  const without = (reason: "busy" | "too-big"): Partial<PlaceFacts> => ({
    results: new Map([["1", { problem: null, skipped: [{ path: "film.mp4", reason }] }]]),
  });
  const whole = { results: new Map([["1", { problem: null, skipped: [] }]]) };
  expect(state(place(null, 0, without("too-big")))).toBe("problem");
  expect(state(place(null, 0, without("too-big")), place(null, 0, whole))).toBe("safe");
  expect(state(place(null, 0, without("busy")))).toBe("safe");
});

test("a copy on the agent's own disk does not hide what the better place has not", () => {
  const results = (skipped: readonly { path: string; reason: "too-big" }[]): Partial<PlaceFacts> => ({
    results: new Map([["1", { problem: null, skipped }]]),
  });
  const near = place(null, 0, { ...results([]), elsewhere: () => false });
  const github = place(null, 0, { ...results([{ path: "film.mp4", reason: "too-big" }]), kind: "github" });
  expect(view([near, github]).state).toBe("problem");
  expect(view([near, github]).agents[0]?.skipped).toHaveLength(1);
  // A cloud program keeps the film online.
  const online: Protection = { by: "online", program: "onedrive", chatsHere: false };
  expect(view([{ ...near, kind: "computer" }, github], online).state).toBe("safe");
  // GitHub leaves an agent with its own copy alone, so it says nothing about the film.
  const own = { ...github, results: new Map([["1", { problem: "own-copy", skipped: [] } as const]]) };
  const full = place(null, 0, {
    ...results([{ path: "film.mp4", reason: "too-big" }]),
    elsewhere: () => false,
  });
  expect(view([full, own], { by: "own-copy", program: null, chatsHere: true }).state).toBe("problem");
});

test("the daily copies on this computer stay in sight while there are some", () => {
  const here = place(null, 3, { kind: "computer", role: () => "none" });
  const none: Protection = { by: "none", program: null, chatsHere: true };
  expect(view([here], none).places).toHaveLength(1);
  expect(view([here], none, []).places[0]?.lastCopyAt).not.toBeNull();
  expect(view([{ ...here, copies: {} }], none).places).toEqual([]);
});

test("the chats alone are no copy of an agent", () => {
  const chats = place(null, 0, { role: () => "chats", online: "onedrive" });
  const seen = view([chats], { by: "online", program: "onedrive", chatsHere: false });
  expect(seen.places[0]).toMatchObject({ home: true, lastCopyAt: null });
  expect(seen.agents[0]?.lastCopyAt).toBeNull();
});

test("a cloud place that is away for a moment is calm, by the time of the chats", () => {
  const online: Protection = { by: "online", program: "onedrive", chatsHere: false };
  const chats = (daysAgo: number): PlaceFacts =>
    place("offline", null, {
      role: () => "chats",
      online: "onedrive",
      chats: { "1": new Date(now.getTime() - daysAgo * 86_400_000).toISOString() },
    });
  expect(view([chats(0)], online).state).toBe("offline");
  expect(view([chats(8)], online).state).toBe("problem");
});

test("an agent that is online shows the time of the copy on this computer", () => {
  const online: Protection = { by: "online", program: "onedrive", chatsHere: false };
  const seen = view([place(null, 0), place(null, 3, { kind: "computer" })], online);
  expect(seen.agents[0]?.lastCopyAt).toBe("2026-12-18T12:00:00.000Z");
});

test("a newer copy on the agent's own disk does not hide that the better one is old", () => {
  const seen = view([place(null, 0, { elsewhere: () => false }), place("offline", 5)]);
  expect(seen.agents[0]?.lastCopyAt).toBe("2026-12-16T12:00:00.000Z");
});

test("a place is complete only with a current copy of every agent on another disk", () => {
  const agents = [agent, { ...agent, id: "2" }, { ...agent, id: "3", backup: false }];
  const at = now.toISOString();
  const good = { problem: null, skipped: [] };
  const results: PlaceFacts["results"] = new Map([
    ["1", good],
    ["2", good],
  ]);
  const complete = (
    more: Partial<PlaceFacts>,
    copies: Record<string, string> = { "1": at, "2": at },
  ): boolean => view([place(null, 0, { copies, results, ...more })], copied, agents).places[0]!.complete;
  expect(complete({})).toBe(true);
  expect(complete({}, { "1": at })).toBe(false);
  expect(complete({ elsewhere: (id) => id === "1" })).toBe(false);
  expect(complete({ waiting: true })).toBe(false);
  expect(complete({ problem: "offline" })).toBe(false);
  const result = (problem: "empty" | null, reason?: "secret" | "busy"): Partial<PlaceFacts> => ({
    results: new Map([
      ...results,
      ["1", { problem, skipped: reason === undefined ? [] : [{ path: "a", reason }] }],
    ]),
  });
  expect(complete(result(null))).toBe(true);
  expect(complete(result("empty"))).toBe(false);
  // Nobody looked yet, such as right after a start.
  expect(complete({ results: new Map() })).toBe(false);
  // The full disk may be the only place with that file.
  expect(complete(result(null, "secret"))).toBe(false);
});

test("a place says itself whether it needs the person", () => {
  const needs = (problem: PlaceProblem | null, days: number): boolean =>
    view([place(problem, days)]).places[0]!.needsPerson;
  expect([needs(null, 0), needs("offline", 1), needs("offline", 20), needs("full", 0)]).toEqual([
    false,
    false,
    true,
    true,
  ]);
});
