// After an update, a supervisor that runs the new program takes the place of this one.
import { startSupervisorInBackground } from "../platform/background.ts";
import { launchdVariable } from "../platform/launchd.ts";
import type { System } from "../platform/system.ts";
import type { CliContext } from "./command.ts";

// Call it once the lock of the supervisor is free. False when nothing could start.
export async function handOver(
  system: Pick<System, "self" | "platform" | "spawn">,
  env: CliContext["env"],
): Promise<boolean> {
  // launchd ties the entry to the program that it loaded, and can refuse another one in its place, also
  // at a restart by itself. `start` loads the entry again. It runs in a session of its own, so the end of
  // this job does not take it along.
  if (env[launchdVariable] === "1")
    return (
      (await system.spawn([...system.self, "start"], {
        detached: true,
        env: { ...env, [launchdVariable]: undefined },
      })) === 0
    );
  return startSupervisorInBackground(system.self, system.platform, env, system.spawn);
}
