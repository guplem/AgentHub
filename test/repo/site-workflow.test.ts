import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const workflows = join(import.meta.dir, "../../.github/workflows");
const site = readFileSync(join(workflows, "site.yml"), "utf8");

test("the site is built again after each release", () => {
  const release = readFileSync(join(workflows, "release.yml"), "utf8");
  const name = /^name: (.+)$/m.exec(release)?.[1] ?? "";
  expect(site).toContain(`workflows: [${name}]`);
  // Only a build that asks GitHub follows the state of the release.
  expect(site).toMatch(/run: bun run site$/m);
});

test("a failed deploy of the site never blocks a change of the app", () => {
  const checks = readFileSync(join(workflows, "checks.yml"), "utf8");
  const needs = /needs: \[([^\]]*)\]/.exec(checks)?.[1] ?? "";
  expect(needs.split(", ")).not.toContain("site");
  expect(site).not.toContain("pull_request");
});
