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
    copies: at === null ? {} : { "1": at.toISOString() },
    results: new Map(),
    online: null,
    role: () => "whole",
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
    home: { path: "/a", online: null, sameDisk: true },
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
