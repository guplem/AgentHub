import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { targets } from "../../scripts/lib/build-args.ts";
import {
  checksumsFileName,
  releaseAssets,
  signatureFileName,
} from "../../src/server/platform/release-files.ts";

const root = join(import.meta.dir, "..", "..");
const workflow = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");

test("the build targets make exactly the release assets", () => {
  expect(Object.values(targets).sort()).toEqual([...releaseAssets].sort());
});

test("the release workflow builds and publishes every asset, the checksums and the signature", () => {
  for (const asset of releaseAssets) expect(workflow).toContain(`dist/${asset}`);
  expect(workflow).toContain("--draft");
  expect(workflow).toContain(`dist/${checksumsFileName}`);
  expect(workflow).toContain(`dist/${signatureFileName}`);
  expect(workflow).toContain("AGENTHUB_RELEASE_SIGNING_KEY");
});

test("the release runs only after the checks passed on a push to main", () => {
  expect(workflow).toContain("workflows: [Checks]");
  expect(workflow).toContain("github.event.workflow_run.conclusion == 'success'");
});
