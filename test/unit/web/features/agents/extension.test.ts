import { expect, test } from "bun:test";
import type { AgentTab } from "../../../../../src/web/app/feature.ts";
import { matchRoute } from "../../../../../src/web/app/routes.ts";
import { agentTabs } from "../../../../../src/web/features/agents/AgentPage.tsx";
import { tileStatus } from "../../../../../src/web/features/agents/status.ts";

const tab = (id: string, order: number): AgentTab => ({
  id,
  order,
  icon: "message",
  label: { catalogue: { en: {}, es: {}, ca: {} }, key: id },
  Panel: () => null,
});

test("the tabs of other features join the files tab in their order, without kept or repeated ids", () => {
  const tabs = agentTabs([
    tab("panel", 10),
    tab("chat", 20),
    tab("settings", 5),
    tab("files", 1),
    tab("chat", 40),
  ]);
  expect(tabs.map((item) => item.id)).toEqual(["panel", "chat", "files"]);
  expect(agentTabs([]).map((item) => item.id)).toEqual(["files"]);
});

test("a feature that only adds a tab owns no address", () => {
  expect(matchRoute([{ path: undefined }, { path: "/settings" }], "/")).toBeNull();
});

test("the tile says what matters most: a lost folder, new things, work, the last activity", () => {
  const badge = { unread: 0, working: false, lastActivityAt: null };
  expect(tileStatus(["missing-folder"], { ...badge, unread: 3 })).toEqual({ kind: "missing" });
  expect(tileStatus([], { ...badge, unread: 2, working: true })).toEqual({ kind: "unread", count: 2 });
  expect(tileStatus([], { ...badge, working: true })).toEqual({ kind: "working" });
  expect(tileStatus(["no-instructions"], { ...badge, lastActivityAt: "2026-12-21T08:10:00Z" })).toEqual({
    kind: "activity",
    at: "2026-12-21T08:10:00Z",
  });
  expect(tileStatus([], badge)).toEqual({ kind: "ready" });
});
