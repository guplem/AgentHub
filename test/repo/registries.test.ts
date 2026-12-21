import { expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import * as commands from "../../src/server/cli/commands/index.ts";
import * as serverFeatures from "../../src/server/features/index.ts";
import * as webFeatures from "../../src/web/features/index.ts";

const root = join(import.meta.dir, "..", "..");

function folders(path: string): string[] {
  return readdirSync(join(root, path))
    .filter((name) => statSync(join(root, path, name)).isDirectory())
    .sort();
}

function files(path: string): string[] {
  return readdirSync(join(root, path))
    .filter((name) => name.endsWith(".ts") && name !== "index.ts")
    .map((name) => name.slice(0, -3))
    .sort();
}

test("every server feature folder is in the server registry, under its own name", () => {
  const listed = Object.values(serverFeatures).map((feature) => feature.name);
  expect(listed.sort()).toEqual(folders("src/server/features"));
});

test("every command file is in the command registry, under its own name", () => {
  const listed = Object.values(commands).map((command) => command.name);
  expect(listed.sort()).toEqual(files("src/server/cli/commands"));
});

test("every web feature folder is in the web registry, under its own id", () => {
  const listed = Object.values(webFeatures).map((feature) => feature.id);
  expect(listed.sort()).toEqual(folders("src/web/features"));
});
