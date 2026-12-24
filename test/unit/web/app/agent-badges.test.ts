import { expect, test } from "bun:test";
import { directId } from "../../../../src/shared/agents.ts";
import { mergeBadges, totalUnread } from "../../../../src/web/app/agent-badges.ts";

test("adds the unread counts, keeps working from any feature, and the latest activity", () => {
  const merged = mergeBadges([
    { a: { unread: 2, lastActivityAt: "2026-12-20T10:00:00.000Z" }, b: { working: true, needsYou: true } },
    { a: { unread: 1, working: false, lastActivityAt: "2026-12-21T08:10:00.000Z" }, c: { unread: -3 } },
  ]);
  expect(merged).toEqual({
    a: { unread: 3, needsYou: false, working: false, lastActivityAt: "2026-12-21T08:10:00.000Z" },
    b: { unread: 0, needsYou: true, working: true, lastActivityAt: null },
    c: { unread: 0, needsYou: false, working: false, lastActivityAt: null },
  });
  expect(totalUnread(merged)).toBe(3);
  const all = mergeBadges([merged, { [directId]: { unread: 5 } }]);
  expect(totalUnread(all)).toBe(8);
  // The agent on the screen shows its own news.
  expect(totalUnread(all, "a")).toBe(5);
});

test("no feature gives no badges", () => {
  expect(mergeBadges([])).toEqual({});
});
