import { expect, test } from "bun:test";
import { isConventionalTitle, parseGitLog, unconventionalTitles } from "../../../scripts/lib/conventional.ts";

test("conventional titles pass, with or without a scope and a bang", () => {
  for (const title of [
    "feat: add the agent grid",
    "fix(web): keep the theme after a reload",
    "feat!: move the data folder",
    "ci: run the unit tests on Windows",
    'Revert "feat: add the agent grid"',
  ]) {
    expect(isConventionalTitle(title)).toBe(true);
  }
});

test("other titles fail", () => {
  for (const title of [
    "Add the agent grid",
    "feature: add x",
    "fix:no space",
    "fix: ",
    "Merge branch 'main'",
  ]) {
    expect(isConventionalTitle(title)).toBe(false);
  }
});

test("git log records split into commits", () => {
  const log = "abc1234\u001ffeat: one\n\nbody\u001e\ndef5678\u001fbad title\u001e\n";
  const commits = parseGitLog(log);
  expect(commits).toEqual([
    { sha: "abc1234", message: "feat: one\n\nbody" },
    { sha: "def5678", message: "bad title" },
  ]);
  expect(unconventionalTitles(commits)).toEqual(["def5678 bad title"]);
});
