import { expect, test } from "bun:test";
import { buildOnMac, type MacRuns } from "../../../scripts/lib/mac-build.ts";

// A GitHub whose clock moves only when somebody waits. `states` is what each look at the run finds.
function github(states: readonly (readonly [string, string | null] | null)[]): {
  readonly runs: MacRuns;
  readonly cancelled: readonly number[];
  readonly waited: () => number;
} {
  let now = 0;
  let look = 0;
  const cancelled: number[] = [];
  const runs: MacRuns = {
    start: () => Promise.resolve(),
    find: () => {
      const state = states[Math.min(look, states.length - 1)] ?? null;
      look += 1;
      return Promise.resolve(state === null ? null : { id: 7, status: state[0], conclusion: state[1] });
    },
    cancel: (id) => {
      cancelled.push(id);
      return Promise.resolve();
    },
    sleep: (ms) => {
      now += ms;
      return Promise.resolve();
    },
    now: () => now,
  };
  return { runs, cancelled, waited: () => now };
}
const limits = { startMs: 5 * 60_000, wholeMs: 20 * 60_000 };

test("a Mac build that ends well gives its run", async () => {
  const { runs } = github([null, ["queued", null], ["in_progress", null], ["completed", "success"]]);
  expect(await buildOnMac(runs, limits)).toEqual({ run: 7 });
});

test("a Mac build that fails gives no run, at once", async () => {
  const { runs, waited } = github([["completed", "failure"]]);
  expect(await buildOnMac(runs, limits)).toHaveProperty("problem");
  expect(waited()).toBeLessThan(60_000);
});

test("a Mac that never comes holds the release for the start time only, and its run ends", async () => {
  const { runs, waited, cancelled } = github([["queued", null]]);
  expect(await buildOnMac(runs, limits)).toHaveProperty("problem");
  expect(waited()).toBeLessThanOrEqual(limits.startMs + 60_000);
  expect(cancelled).toEqual([7]);
});

test("a build that hangs ends with the whole time", async () => {
  const { runs, waited, cancelled } = github([["in_progress", null]]);
  expect(await buildOnMac(runs, limits)).toHaveProperty("problem");
  expect(waited()).toBeLessThanOrEqual(limits.wholeMs + 60_000);
  expect(cancelled).toEqual([7]);
});

test("a run that GitHub never lists is given up too", async () => {
  const { runs, cancelled } = github([null]);
  expect(await buildOnMac(runs, limits)).toHaveProperty("problem");
  expect(cancelled).toEqual([]);
});

test("one look that fails does not end the wait", async () => {
  const { runs } = github([["completed", "success"]]);
  let first = true;
  const find = runs.find;
  const shaky: MacRuns = {
    ...runs,
    find: () => {
      if (!first) return find();
      first = false;
      return Promise.reject(new Error("502"));
    },
  };
  expect(await buildOnMac(shaky, limits)).toEqual({ run: 7 });
});
