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

test("the build targets make exactly the release assets", () => {
  expect(Object.values(targets).sort()).toEqual([...releaseAssets, ...macosAssets].sort());
});

test("the release workflow builds and publishes every asset, the checksums and the signature", () => {
  for (const asset of releaseAssets) expect(workflow).toContain(`asset: ${asset}`);
  for (const asset of macosAssets) expect(workflow).toContain(asset);
  expect(workflow).toContain("scripts/write-checksums.ts dist");
  expect(workflow).toContain("--draft");
  expect(workflow).toContain(`dist/${checksumsFileName}`);
  expect(workflow).toContain(`dist/${signatureFileName}`);
  expect(workflow).toContain("AGENTHUB_RELEASE_SIGNING_KEY");
});

const job = (name: string): string =>
  new RegExp(`^ {2}${name}:\\n(?:(?: {4}.*| *)\\n)*`, "m").exec(workflow)?.[0] ?? "";

test("a Mac never stops a release, and Windows and Linux always do", () => {
  for (const name of ["build-macos", "try-macos-arm64"])
    expect(job(name)).toContain("    continue-on-error: true\n");
  expect(job("build")).not.toContain("continue-on-error");
  const publish = job("publish");
  expect(publish).toContain("needs: [version, build, build-macos, try-macos-arm64]");
  // Without this, a Mac job that failed or never ran would skip the publish job.
  expect(publish).toContain("!cancelled() && needs.build.result == 'success'");
  expect(publish).toContain("needs.try-macos-arm64.outputs.broken != 'true'");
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
