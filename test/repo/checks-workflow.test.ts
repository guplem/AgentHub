import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const workflow = readFileSync(join(import.meta.dir, "..", "..", ".github/workflows/checks.yml"), "utf8");
// The text of each job, by its name.
const jobs = new Map(
  (workflow.split("\njobs:\n")[1] ?? "")
    .split(/^(?= {2}[a-z][a-z0-9-]*:$)/m)
    .flatMap((text) => /^ {2}([a-z][a-z0-9-]*):$/m.exec(text)?.[1] ?? [])
    .map((name) => [
      name,
      new RegExp(`^ {2}${name}:\\n(?:(?: {4}.*| *)\\n)*`, "m").exec(workflow)?.[0] ?? "",
    ]),
);

test("check needs every other job", () => {
  const needs = /needs: \[(.*)\]/.exec(jobs.get("check") ?? "")?.[1]?.split(", ") ?? [];
  expect(needs.toSorted()).toEqual([...jobs.keys()].filter((name) => name !== "check").toSorted());
});

test("no check waits for a Mac itself, and main does not wait for them at all", () => {
  expect(workflow).not.toMatch(/runs-on: macos|os: \[?macos/);
  const onlyInPullRequests = /^ {4}if: github\.event_name == 'pull_request'$/m;
  for (const [name, text] of jobs)
    expect([name, onlyInPullRequests.test(text)]).toEqual([name, name === "macs"]);
  const macs = readFileSync(join(import.meta.dir, "..", "..", ".github/workflows/macs.yml"), "utf8");
  // The watcher knows them by this word.
  expect(macs.match(/^ {2}(?!pull)[a-z-]+:$/gm)).toEqual(["  macos:", "  install-macos:"]);
  expect(macs).not.toContain("push:");
});
