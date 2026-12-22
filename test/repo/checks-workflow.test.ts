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

test("a red Mac on main never holds back the release of Windows and Linux", () => {
  const macs = [...jobs].filter(([, text]) => text.includes("macos-latest"));
  expect(macs.length).toBeGreaterThan(0);
  for (const [, text] of macs)
    expect(text).toContain("continue-on-error: ${{ github.event_name == 'push' }}");
});
