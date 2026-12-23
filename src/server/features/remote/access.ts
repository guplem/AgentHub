// What Agent Hub remembers of the address inside Tailscale, and how an uninstall takes it away.
import { existsSync } from "node:fs";
import { z } from "zod";
import type { Env } from "../../config.ts";
import { runCommand, type RunCommand } from "../../platform/command.ts";
import { agenthubPaths } from "../../state/paths.ts";
import { jsonStore } from "../../state/store.ts";
import { findTailscale, realTailscale } from "./tailscale.ts";

export const StoredAccess = z.object({ wasReady: z.boolean(), port: z.number().nullable().default(null) });

// Tailscale keeps the address after Agent Hub is gone, and it would lead to the next program that
// uses the port. Never throws, and stops a Tailscale that does not answer.
export async function stopSharing(
  home: string,
  env: Env,
  platform: NodeJS.Platform,
  run: RunCommand = runCommand,
): Promise<void> {
  const file = agenthubPaths(home).stateFile("remote.access");
  if (!existsSync(file) || env["AGENTHUB_TAILSCALE"] === "fake") return;
  const { port } = await jsonStore(file, StoredAccess, () => ({ wasReady: false, port: null })).read();
  if (port === null) return;
  const program = findTailscale({ platform, env, exists: existsSync, which: (name) => Bun.which(name) });
  await realTailscale(run, () => program, platform).unserve(port);
}
