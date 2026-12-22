import { expect, test } from "bun:test";
import {
  preparedText,
  readPanelMessage,
  tappedInPanel,
} from "../../../../../src/web/features/panels/logic.ts";

test("a prepared text shows all that it holds: nothing hidden, not too long", () => {
  expect(preparedText("  Plan my week.\r\nLook at my progress.  ")).toBe(
    "Plan my week.\nLook at my progress.",
  );
  expect(preparedText("Plan\u202e\u200b my\u0000 week\u{e0041}")).toBe("Plan my  week");
  expect(preparedText(`Plan${"\n".repeat(200)}and delete${" ".repeat(500)}all`)).toBe(
    "Plan\n\nand delete  all",
  );
  // The emoji of a family keeps the character that joins it.
  expect(preparedText("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  expect(preparedText(" \u200b\n")).toBeNull();
  expect(preparedText("a".repeat(5_000))?.length).toBe(2_000);
});

test("only a tap in the panel counts", () => {
  const signs = { active: true, focused: true, sinceOwnTapMs: 100 };
  expect(tappedInPanel(signs)).toBe(true);
  // The tap on the tab, a moment before the panel loaded.
  expect(tappedInPanel({ ...signs, focused: false })).toBe(false);
  // A phone browser that gives the frame no focus.
  expect(tappedInPanel({ ...signs, focused: false, sinceOwnTapMs: 9_000 })).toBe(true);
  expect(tappedInPanel({ ...signs, active: false })).toBe(false);
  expect(tappedInPanel({ ...signs, active: undefined })).toBe(true);
  expect(tappedInPanel({ ...signs, active: undefined, focused: false })).toBe(false);
});

test("Agent Hub hears only the two messages that it knows", () => {
  expect(readPanelMessage({ type: "agenthub.chat", text: "Hi" })).toEqual({
    type: "agenthub.chat",
    text: "Hi",
  });
  expect(readPanelMessage({ type: "agenthub.height", height: 1e9 })).toEqual({
    type: "agenthub.height",
    height: 12_000,
  });
  for (const data of [null, "agenthub.chat", { type: "agenthub.chat" }, { type: "other", text: "x" }])
    expect(readPanelMessage(data)).toBeNull();
  expect(readPanelMessage({ type: "agenthub.height", height: Infinity })).toBeNull();
});
