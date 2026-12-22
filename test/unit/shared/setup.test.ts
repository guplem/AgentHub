import { expect, test } from "bun:test";
import { changeSetup, freshSetup, SetupState } from "../../../src/shared/setup.ts";

const settle = (state: SetupState, part: SetupState["part"], as: "done" | "skipped"): SetupState =>
  part === "ready" ? state : changeSetup(state, { do: "settle", part, as });

test("each part leads to the next one, and the last one to the end", () => {
  let state = settle(freshSetup, "ai", "done");
  // The safe place decides where the first agent lives, so it comes first.
  expect(state.part).toBe("backups");
  state = settle(state, "backups", "skipped");
  expect(state.part).toBe("agent");
  state = settle(state, "agent", "done");
  state = settle(state, "phone", "skipped");
  expect(state.part).toBe("computer");
  state = settle(state, "computer", "done");
  expect(state.part).toBe("ready");
  expect(state.parts.phone).toBe("skipped");
  expect(changeSetup(state, { do: "finish" }).finished).toBe(true);
});

test("the AI cannot be left out: the setup comes back to it and does not finish", () => {
  let state = settle(freshSetup, "ai", "skipped");
  expect(state.parts.ai).toBe("todo");
  state = changeSetup(state, { do: "open", part: "agent" });
  for (const part of ["agent", "phone", "backups", "computer"] as const)
    state = settle(state, part, "skipped");
  expect(state.part).toBe("ai");
  expect(changeSetup(state, { do: "finish" }).finished).toBe(false);
});

test("a part left for later can be done later, and the setup goes on where it was", () => {
  let state = freshSetup;
  for (const part of ["ai", "backups", "agent"] as const) state = settle(state, part, "done");
  state = settle(state, "phone", "skipped");
  state = changeSetup(state, { do: "open", part: "phone" });
  state = settle(state, "phone", "done");
  expect(state.part).toBe("computer");
});

test("to run it again keeps it finished, so it does not open by itself", () => {
  const done: SetupState = { ...settle(freshSetup, "ai", "done"), finished: true };
  const again = changeSetup(done, { do: "again" });
  expect(again).toEqual({ ...freshSetup, finished: true, welcomed: true });
});

test("the first words show once, at the start of a new setup", () => {
  expect(freshSetup.welcomed).toBe(false);
  const begun = changeSetup(freshSetup, { do: "begin" });
  expect(begun).toEqual({ ...freshSetup, welcomed: true });
  // Any other step means that the person is past them.
  expect(settle(freshSetup, "ai", "done").welcomed).toBe(true);
});

test("a setup that began before there were first words goes on without them", () => {
  const { welcomed: _none, ...older } = settle(freshSetup, "ai", "done");
  expect(SetupState.parse(older).welcomed).toBe(true);
});
