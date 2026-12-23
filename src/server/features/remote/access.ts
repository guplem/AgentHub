// What Agent Hub remembers of the address inside Tailscale, and how an uninstall takes it away.
import { existsSync } from "node:fs";
import { z } from "zod";
import type { Env } from "../../config.ts";
import type { System } from "../../platform/system.ts";
import { agenthubPaths } from "../../state/paths.ts";
import { jsonStore } from "../../state/store.ts";
import { findTailscale, tailscaleEnv, unserveCommand } from "./tailscale.ts";

export const StoredAccess = z.object({ wasReady: z.boolean(), port: z.number().nullable().default(null) });

// Tailscale keeps the address after Agent Hub is gone, and it would lead to the next program that
// uses the port. Never throws, and never waits long for a Tailscale that hangs.
export async function stopSharing(home: string, env: Env, system: System): Promise<void> {
  const file = agenthubPaths(home).stateFile("remote.access");
  if (!existsSync(file) || env["AGENTHUB_TAILSCALE"] === "fake") return;
  const { platform } = system;
  try {
    const { port } = await jsonStore(file, StoredAccess, () => ({ wasReady: false, port: null })).read();
    if (port === null) return;
    const program = findTailscale({ platform, env, exists: existsSync, which: (name) => Bun.which(name) });
    const command = unserveCommand(program, port);
    const off = system.spawn(command, { detached: false, env: { ...env, ...tailscaleEnv(platform) } });
    await Promise.race([off, Bun.sleep(5_000)]);
  } catch {
    // Tailscale is gone too, or does not answer.
  }
}
