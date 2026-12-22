import { expect, test } from "bun:test";
import { assetsToPublish } from "../../../scripts/lib/release-assets.ts";
import { macosAssets, releaseAssets } from "../../../src/server/platform/release-files.ts";

test("a release holds all files of Windows and Linux, and both Mac files or none", () => {
  const all = [...releaseAssets, ...macosAssets];
  expect(assetsToPublish(all)).toEqual({ files: all, missing: [] });
  expect(assetsToPublish(releaseAssets)).toEqual({ files: [...releaseAssets], missing: [] });
  // One Mac file alone is half a release for the Macs: it stays out.
  expect(assetsToPublish([...releaseAssets, macosAssets[0]])).toEqual({
    files: [...releaseAssets],
    missing: [],
  });
});

test("a release with no file for Windows or Linux is not whole", () => {
  const some = all().filter((name) => name !== "agenthub-windows-x64.exe");
  expect(assetsToPublish(some).missing).toEqual(["agenthub-windows-x64.exe"]);
});

const all = (): string[] => [...releaseAssets, ...macosAssets];
