import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { webFiles } from "../../src/web/static.ts";

const root = join(import.meta.dir, "..", "..");

test("every icon of the web manifest is served at its address, from a file that exists", () => {
  const manifest = JSON.parse(readFileSync(join(root, "src/web/manifest.webmanifest"), "utf8")) as {
    icons: { src: string }[];
  };
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons) {
    const file = webFiles[icon.src];
    expect(file).toBeDefined();
    expect(existsSync(file ?? "")).toBe(true);
  }
});
