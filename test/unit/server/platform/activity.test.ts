import { expect, test } from "bun:test";
import { createActivity, type ActivityState } from "../../../../src/server/platform/activity.ts";

test("is idle with nothing marked", () => {
  const activity = createActivity();
  expect(activity.state()).toBe("idle");
  expect(activity.isIdle()).toBe(true);
});

test("is working while any work is marked, and idle once every mark is undone", () => {
  const activity = createActivity();
  const first = activity.mark("working");
  const second = activity.mark("working");
  expect(activity.state()).toBe("working");
  first();
  first();
  expect(activity.state()).toBe("working");
  second();
  expect(activity.isIdle()).toBe(true);
});

test("a question for the person wins over work", () => {
  const activity = createActivity();
  activity.mark("working");
  const question = activity.mark("needs_you");
  expect(activity.state()).toBe("needs_you");
  expect(activity.isIdle()).toBe(false);
  question();
  expect(activity.state()).toBe("working");
});

test("tells listeners each change of state, once", () => {
  const activity = createActivity();
  const seen: ActivityState[] = [];
  const stop = activity.onChange((state) => {
    seen.push(state);
  });
  activity.onChange(() => {
    throw new Error("a broken listener");
  });
  const one = activity.mark("working");
  const two = activity.mark("working");
  one();
  two();
  stop();
  activity.mark("needs_you");
  expect(seen).toEqual(["working", "idle"]);
});
