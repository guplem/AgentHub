import { expect, test } from "bun:test";
import { watchMacs, type MacJob, type MacJobs } from "../../../scripts/lib/mac-watch.ts";

const minute = 60_000;
const waits: MacJob = { name: "macos", status: "queued", conclusion: null, started: false };
const works: MacJob = { ...waits, status: "in_progress", started: true };
const ended = (conclusion: string, started = true): MacJob => ({
  ...waits,
  status: "completed",
  conclusion,
  started,
});

// A GitHub whose clock moves only when somebody waits. `at` gives the jobs of each moment.
function github(at: (now: number) => readonly MacJob[] | null): {
  readonly jobs: MacJobs;
  readonly cancels: () => number;
  readonly waited: () => number;
} {
  let now = 0;
  let cancels = 0;
  return {
    jobs: {
      find: () => Promise.resolve(at(now)),
      cancel: () => {
        cancels += 1;
        return Promise.resolve();
      },
      sleep: (ms) => {
        now += ms;
        return Promise.resolve();
      },
      now: () => now,
    },
    cancels: () => cancels,
    waited: () => now,
  };
}
const limits = { startMs: 5 * minute, wholeMs: 18 * minute };

test("the Macs passed", async () => {
  const { jobs, cancels } = github((now) => [now < minute ? works : ended("success"), ended("success")]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: true, missing: [] });
  expect(cancels()).toBe(0);
});

test("a Mac that never comes holds nothing back for more than the limit, and its run ends", async () => {
  const { jobs, cancels, waited } = github(() => [ended("success"), { ...waits, name: "install-macos" }]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: true, missing: ["install-macos"] });
  expect(waited()).toBe(5 * minute);
  expect(cancels()).toBe(1);
});

test("a Mac that works may finish after the limit, and the one that never came is not waited for", async () => {
  const { jobs } = github((now) => [
    now < 7 * minute ? works : ended("success"),
    { ...waits, name: "other" },
  ]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: true, missing: ["other"] });
});

test("a job that a Mac takes late is no problem while it works, but its failure counts", async () => {
  const first = (now: number): MacJob => (now < 9 * minute ? works : ended("success"));
  const late = { ...works, name: "late" };
  const queued = { ...waits, name: "late" };
  const { jobs, waited } = github((now) => [first(now), now < 7 * minute ? queued : late]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: true, missing: ["late"] });
  expect(waited()).toBe(9 * minute);
  const failing = github((now) => [
    first(now),
    now < 7 * minute ? queued : { ...ended("failure"), name: "late" },
  ]);
  expect(await watchMacs(failing.jobs, limits)).toEqual({ passed: false, problem: "late ended as failure." });
});

test("a test that fails on a Mac fails the check at once", async () => {
  const { jobs, waited } = github((now) => [now < minute ? works : ended("failure"), waits]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: false, problem: "macos ended as failure." });
  expect(waited()).toBe(minute);
});

test("a job that GitHub cancelled counts as missing only when no Mac ever took it", async () => {
  expect(await watchMacs(github(() => [ended("cancelled", false)]).jobs, limits)).toEqual({
    passed: true,
    missing: ["macos"],
  });
  // One that ran out of its time.
  expect(await watchMacs(github(() => [ended("cancelled")]).jobs, limits)).toEqual({
    passed: false,
    problem: "macos ended as cancelled.",
  });
});

test("a Mac that hangs fails the check", async () => {
  const { jobs, cancels } = github(() => [works]);
  expect(await watchMacs(jobs, limits)).toEqual({ passed: false, problem: "macos took too long." });
  // The run of the watcher itself can be the one of the Macs: it must end red, not cancelled.
  expect(cancels()).toBe(0);
});

test("a run that GitHub does not show, or no answer, holds nothing back", async () => {
  expect(await watchMacs(github(() => null).jobs, limits)).toEqual({ passed: true, missing: ["every Mac"] });
  const { jobs } = github(() => null);
  const silent: MacJobs = { ...jobs, find: () => Promise.reject(new Error("GitHub is away")) };
  expect(await watchMacs(silent, limits)).toEqual({ passed: true, missing: ["every Mac"] });
});
