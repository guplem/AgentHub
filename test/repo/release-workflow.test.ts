import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { targets } from "../../scripts/lib/build-args.ts";
import {
  checksumsFileName,
  installScripts,
  macosAssets,
  releaseAssets,
  signatureFileName,
} from "../../src/server/platform/release-files.ts";

const root = join(import.meta.dir, "..", "..");
const workflow = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
const macBuild = readFileSync(join(root, ".github/workflows/build-macos.yml"), "utf8");

test("the build targets make exactly the release assets", () => {
  expect(Object.values(targets).sort()).toEqual([...releaseAssets, ...macosAssets].sort());
});

test("the release workflow builds and publishes every asset, the checksums and the signature", () => {
  for (const asset of releaseAssets) expect(workflow).toContain(`asset: ${asset}`);
  for (const asset of macosAssets) expect(macBuild).toContain(`dist/${asset}\n`);
  expect(workflow).toContain("scripts/write-checksums.ts dist");
  expect(workflow).toContain("--draft");
  expect(workflow).toContain(`dist/${checksumsFileName}`);
  expect(workflow).toContain(`dist/${signatureFileName}`);
  expect(workflow).toContain("AGENTHUB_RELEASE_SIGNING_KEY");
});

const job = (name: string): string =>
  new RegExp(`^ {2}${name}:\\n(?:(?: {4}.*| *)\\n)*`, "m").exec(workflow)?.[0] ?? "";

test("a Mac never stops a release, and Windows and Linux always do", () => {
  const macs = job("build-macos");
  expect(macs).toContain("    continue-on-error: true\n");
  // A job that runs out of time counts as cancelled, and a step as failed: each long step has its own time.
  expect(macs.match(/^ {8}timeout-minutes: \d+$/gm)?.length).toBe(macs.match(/^ {6}- /gm)?.length);
  // A job can wait a day for a Mac. So no job of the release runs on one.
  expect(workflow).not.toMatch(/runs-on: macos|os: macos/);
  expect(macBuild).toContain(
    "run-name: Mac programs ${{ inputs.version }} for release run ${{ inputs.release }}",
  );
  expect(job("build")).not.toContain("continue-on-error");
  const publish = job("publish");
  expect(publish).toContain("needs: [version, build, build-macos]");
  // Without this, a Mac job that failed or never ran would skip the publish job.
  expect(publish).toContain("!cancelled() && needs.build.result == 'success'");
  // Apple chip runners are often not free, and no release waits for one.
  expect(macBuild).not.toContain("macos-latest");
});

test("only Mac files that arrived whole go out, and no file of an older draft", () => {
  const publish = job("publish");
  expect(publish).toContain("path: macos\n");
  expect(publish).toContain("if: steps.macs.outcome == 'success'");
  expect(publish).toContain("gh release delete");
  expect(publish).not.toContain("--clobber");
});

test("the check of a published release fails when it cannot read the release", () => {
  const installed = readFileSync(join(root, ".github/workflows/installed.yml"), "utf8");
  expect(installed).toContain("shell: bash");
  expect(installed).not.toMatch(/curl[^\n]*\| tee/);
  // A Release run that skipped starts this workflow too, and must not end the check of the release before.
  expect(installed).not.toMatch(/^concurrency:/m);
});

test("the release runs only after the checks passed on a push to main", () => {
  expect(workflow).toContain("workflows: [Checks]");
  expect(workflow).toContain("github.event.workflow_run.conclusion == 'success'");
});

test("the release publishes the install and uninstall scripts, which exist in install/", () => {
  for (const script of installScripts) {
    expect(workflow).toContain(`dist/${script}`);
    expect(readFileSync(join(root, "install", script), "utf8").length).toBeGreaterThan(0);
  }
});

test("the PowerShell scripts are pure ASCII, so Windows PowerShell reads them right after a download", () => {
  for (const script of installScripts.filter((name) => name.endsWith(".ps1"))) {
    expect(readFileSync(join(root, "install", script)).some((byte) => byte > 127)).toBe(false);
  }
});
