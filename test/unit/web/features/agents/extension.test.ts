import { expect, test } from "bun:test";
import type { AgentLayout } from "../../../../../src/shared/agents.ts";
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

const layout = (panel: boolean): AgentLayout => ({
  instructions: "agents",
  memory: null,
  exports: false,
  panel,
  skills: [],
  warnings: [],
});

test("the tabs of other features join the files tab in their order, without kept or repeated ids", () => {
  const tabs = agentTabs(
    [tab("panel", 10), tab("chat", 20), tab("settings", 5), tab("files", 1), tab("chat", 40)],
    layout(false),
  );
  expect(tabs.map((item) => item.id)).toEqual(["panel", "chat", "files"]);
  expect(agentTabs([], layout(false)).map((item) => item.id)).toEqual(["files"]);
});

test("a tab that only some agents have shows for them alone", () => {
  const panel = { ...tab("panel", 5), shows: (found: AgentLayout) => found.panel };
  const ids = (has: boolean): string[] =>
    agentTabs([tab("chat", 10), panel], layout(has)).map(({ id }) => id);
  expect(ids(true)).toEqual(["panel", "chat", "files"]);
  expect(ids(false)).toEqual(["chat", "files"]);
});

test("a feature that only adds a tab owns no address", () => {
  expect(matchRoute([{ path: undefined }, { path: "/settings" }], "/")).toBeNull();
});

test("the tile says what matters most: a lost folder, new things, work, the last activity", () => {
  const badge = { unread: 0, needsYou: false, working: false, lastActivityAt: null };
  expect(tileStatus(["missing-folder"], { ...badge, unread: 3 }, true)).toEqual({ kind: "missing" });
  expect(tileStatus([], { ...badge, unread: 2, working: true }, true)).toEqual({ kind: "unread", count: 2 });
  // A question waits for the person: that matters more than what is new.
  expect(tileStatus([], { ...badge, unread: 2, needsYou: true }, true)).toEqual({ kind: "needs-you" });
  expect(tileStatus([], { ...badge, working: true }, true)).toEqual({ kind: "working" });
  expect(tileStatus(["no-instructions"], { ...badge, lastActivityAt: "2026-12-21T08:10:00Z" }, true)).toEqual(
    {
      kind: "activity",
      at: "2026-12-21T08:10:00Z",
    },
  );
  expect(tileStatus([], badge, true)).toEqual({ kind: "new" });
  // Nobody knows yet whether it has chats.
  expect(tileStatus([], badge, false)).toEqual({ kind: "unknown" });
});
