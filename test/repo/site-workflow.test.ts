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

test("a Release run that did not succeed starts no deploy, and replaces none that waits", () => {
  const jobs = site.slice(site.indexOf("\njobs:"));
  expect(jobs).toContain("github.event.workflow_run.conclusion == 'success'");
  expect(jobs).toContain("concurrency:");
  expect(site.slice(0, site.indexOf("\njobs:"))).not.toContain("concurrency:");
});

test("the site is no check of a pull request, so it never blocks a change of the app", () => {
  expect(site).not.toContain("pull_request");
});
