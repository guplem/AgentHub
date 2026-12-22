import { expect, test } from "bun:test";
import type { BackupAgent, BackupPlace, BackupsView } from "../../../../../src/shared/backups.ts";
import type { Protection } from "../../../../../src/shared/protection.ts";
import {
  headline,
  lastShown,
  needsFirstPlace,
  troubleOf,
  uncopied,
} from "../../../../../src/web/features/backups/state.ts";

const agent = (name: string, change: Partial<BackupAgent> = {}): BackupAgent => ({
  id: name,
  name,
  color: "blue",
  icon: "bot",
  backup: true,
  lastCopyAt: "2026-12-21T11:00:00.000Z",
  problem: null,
  ownCopy: false,
  protection: { by: "copied", program: null, chatsHere: false },
  skipped: [],
  ...change,
});
const by = (kind: Protection["by"], chatsHere = false): Partial<BackupAgent> => ({
  protection: { by: kind, program: null, chatsHere },
});
const place = (id: string, change: Partial<BackupPlace> = {}): BackupPlace => ({
  id,
  kind: "folder",
  path: `/${id}`,
  link: null,
  problem: null,
  copying: null,
  waiting: false,
  trying: false,
  lastCopyAt: "2026-12-21T11:00:00.000Z",
  lastChatsAt: null,
  online: null,
  home: false,
  needsPerson: change.problem !== undefined && change.problem !== null,
  complete: false,
  ...change,
});
const view = (change: Partial<BackupsView>): BackupsView => ({
  enabled: true,
  historyDays: 14,
  state: "safe",
  lastCopyAt: null,
  places: [place("disk")],
  agents: [agent("Class")],
  home: {
    path: "/a",
    protection: { by: "none", program: null, chatsHere: true },
    online: null,
    sameDisk: true,
  },
  ...change,
});

test("says that all are safe only when every agent has a copy somewhere", () => {
  expect(headline(view({}))).toBe("state-safe");
  expect(headline(view({ agents: [agent("Class"), agent("Invoices", { backup: false })] }))).toBe(
    "state-all-but",
  );
  const many = ["A", "B", "C", "D"].map((name) => agent(name, { backup: false }));
  expect(headline(view({ agents: [agent("Class"), ...many] }))).toBe("state-all-but-many");
});

test("an agent that another program keeps is safe with its switch off", () => {
  const off = { backup: false };
  const agents = [
    agent("Drive", { ...off, ...by("online") }),
    agent("Git", { ...off, ...by("own-copy") }),
    agent("Disk", { ...off, ...by("copied") }),
    agent("Bare", { ...off, ...by("none") }),
  ];
  expect(uncopied(view({ agents })).map((each) => each.name)).toEqual(["Disk", "Bare"]);
});

test("with every switch off, the page does not say that there is no agent", () => {
  const off = agent("Class", { backup: false });
  expect(headline(view({ state: "nothing", agents: [] }))).toBe("state-nothing");
  expect(headline(view({ state: "nothing", agents: [off] }))).toBe("state-none-on");
  const online = agent("Drive", { backup: false, ...by("online") });
  expect(headline(view({ state: "nothing", agents: [online] }))).toBe("state-elsewhere");
  expect(headline(view({ state: "copying", agents: [off] }))).toBe("state-copying");
});

test("names what is wrong: a place first, then an agent, then a file", () => {
  const full = place("disk", { problem: "full" });
  const gone = agent("Class", { problem: "missing" });
  const file = { path: "a?.md", reason: "name" } as const;
  const stuck = agent("Gym", { skipped: [{ path: "b", reason: "busy" }, file] });
  const state = "problem" as const;
  expect(troubleOf(view({ state, places: [full], agents: [gone] }))).toEqual({
    kind: "place",
    place: full,
    other: null,
  });
  const other = place("cloud", { complete: true });
  expect(troubleOf(view({ state, places: [full, other] }))).toMatchObject({ other });
  expect(troubleOf(view({ state, agents: [stuck, gone] }))).toEqual({ kind: "agent", agent: gone });
  expect(troubleOf(view({ state, agents: [stuck] }))).toEqual({ kind: "file", agent: stuck, file });
  expect(troubleOf(view({}))).toBeNull();
});

test("only a place that holds every agent elsewhere counts as the other one", () => {
  const full = place("disk", { problem: "full" });
  const computer = place("computer", { kind: "computer", complete: true });
  expect(troubleOf(view({ state: "problem", places: [full, place("new"), computer] }))).toMatchObject({
    other: null,
  });
});

test("names the place that is away for long, and not one that is away for an hour", () => {
  const hour = place("hour", { problem: "offline", needsPerson: false });
  const weeks = place("weeks", { problem: "offline" });
  expect(troubleOf(view({ state: "problem", places: [hour, weeks] }))).toMatchObject({ place: weeks });
  expect(troubleOf(view({ state: "offline", places: [hour] }))).toBeNull();
});

test("the top card tells the time of the last copy, but not with a problem", () => {
  const ago = (iso: string): string => `ago ${iso}`;
  const lastCopyAt = "2026-12-21T11:00:00.000Z";
  expect(lastShown(view({ lastCopyAt }), ago)).toBe(`ago ${lastCopyAt}`);
  expect(lastShown(view({ lastCopyAt, state: "copying" }), ago)).toBe(`ago ${lastCopyAt}`);
  expect(lastShown(view({ lastCopyAt, state: "offline" }), ago)).toBe(`ago ${lastCopyAt}`);
  expect(lastShown(view({ lastCopyAt: null }), ago)).toBeNull();
  expect(lastShown(view({ lastCopyAt, state: "problem" }), ago)).toBeNull();
});

test("the daily copies on this computer are no place that the person picked", () => {
  const here = place("computer", { kind: "computer" });
  expect(needsFirstPlace(view({ state: "no-place", places: [] }))).toBe(true);
  expect(needsFirstPlace(view({ state: "part", places: [here] }))).toBe(true);
  expect(needsFirstPlace(view({ state: "part", places: [here, place("disk")] }))).toBe(false);
  expect(needsFirstPlace(view({ state: "safe", places: [here] }))).toBe(false);
});
