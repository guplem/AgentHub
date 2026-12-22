import { expect, test } from "bun:test";
import { bumpOf, latestVersionTag, nextVersion, releaseNotes } from "../../../scripts/lib/release-version.ts";

const commit = (message: string, sha = "abc1234"): { sha: string; message: string } => ({ sha, message });

test("each title picks its bump", () => {
  expect(bumpOf(commit("feat: add the agent grid"))).toBe("minor");
  expect(bumpOf(commit("feat(web)!: move the data folder"))).toBe("major");
  expect(bumpOf(commit("fix: keep the theme\n\nBREAKING CHANGE: the old store is gone"))).toBe("major");
  for (const type of ["fix", "perf", "refactor", "build"])
    expect(bumpOf(commit(`${type}: something`))).toBe("patch");
  for (const type of ["docs", "test", "chore", "ci", "style"])
    expect(bumpOf(commit(`${type}: something`))).toBe(null);
  expect(bumpOf(commit('Revert "feat: x"'))).toBe("patch");
  expect(bumpOf(commit('Revert "docs: x"'))).toBe(null);
  expect(bumpOf(commit("revert: fix: the theme"))).toBe("patch");
  expect(bumpOf(commit("revert: ci: the cache"))).toBe(null);
});

test("the next version follows the biggest bump since the last tag", () => {
  expect(nextVersion("0.1.0", [commit("fix: a"), commit("feat: b")])).toBe("0.2.0");
  expect(nextVersion("0.2.3", [commit("fix: a")])).toBe("0.2.4");
  expect(nextVersion("0.2.3", [commit("feat!: a")])).toBe("1.0.0");
});

test("commits that release nothing give no version", () => {
  expect(nextVersion("0.2.3", [commit("docs: a"), commit("ci: b")])).toBeNull();
  expect(nextVersion("0.2.3", [])).toBeNull();
});

test("the first release is 0.1.0 when anything releases", () => {
  expect(nextVersion(null, [commit("feat: a"), commit("feat!: b")])).toBe("0.1.0");
  expect(nextVersion(null, [commit("docs: a")])).toBeNull();
});

test("a version set by hand above the picked one wins, but never releases by itself", () => {
  expect(nextVersion("0.8.0", [commit("build: a")], "1.0.0")).toBe("1.0.0");
  expect(nextVersion("0.8.0", [commit("feat: a")], "1.0.0")).toBe("1.0.0");
  expect(nextVersion("1.0.0", [commit("fix: a")], "1.0.0")).toBe("1.0.1");
  expect(nextVersion("1.9.0", [commit("feat: a")], "1.0.0")).toBe("1.10.0");
  expect(nextVersion("0.8.0", [commit("docs: a")], "1.0.0")).toBeNull();
  expect(nextVersion(null, [commit("feat: a")], "1.0.0")).toBe("1.0.0");
});

test("the latest tag is the highest version tag", () => {
  expect(latestVersionTag(["v0.1.0", "v0.10.0", "v0.9.1", "nightly", "v1.0"])).toBe("0.10.0");
  expect(latestVersionTag([])).toBeNull();
});

test("the notes list features and fixes, and leave out the rest", () => {
  const notes = releaseNotes([
    commit("feat: add <b>grid</b>", "a1"),
    commit("fix: x", "b2"),
    commit("docs: y", "c3"),
  ]);
  expect(notes).toContain("## Features\n\n- add &lt;b>grid&lt;/b> (a1)");
  expect(notes).toContain("## Fixes\n\n- x (b2)");
  expect(notes).not.toContain("y (c3)");
});
