// Start, stop and restart a running Agent Hub from the command line. The commands `start`,
// `stop`, `restart`, `open` and `port` share these steps.
import { readConfig, type AppConfig } from "../config.ts";
import { startSupervisorInBackground } from "../platform/background.ts";
import { isLockFresh, runningInstancePid } from "../platform/instance-lock.ts";
import { readLocalStatus, requestLocal } from "../platform/local-server.ts";
import { readStartProblem } from "../platform/start-problem.ts";
import { agenthubPaths } from "../state/paths.ts";
import type { DesktopStatus } from "../../shared/desktop.ts";
import type { CliContext } from "./command.ts";

const pollMs = 250;
// A first start on a slow computer, with an antivirus that checks the new program, takes a while.
const startWaitMs = 90_000;
const stopWaitMs = 30_000;

export type StartResult =
  | { readonly kind: "running"; readonly status: DesktopStatus; readonly already: boolean }
  | { readonly kind: "port_taken"; readonly port: number }
  | { readonly kind: "failed" };

function heldNow(lockFile: string, context: CliContext): boolean {
  return runningInstancePid(lockFile, context.system) !== null && isLockFresh(lockFile, Date.now());
}

// Waits until the server answers on the port of the stored settings, or a start problem appears.
async function waitForStart(
  context: CliContext,
  since: number,
  isNew: (status: DesktopStatus) => boolean,
): Promise<StartResult> {
  for (let waited = 0; waited < startWaitMs; waited += pollMs) {
    // The port can change while the supervisor waits, so read it again each time.
    const config = readConfig(context.env);
    const status = await readLocalStatus(config.port, 1_000);
    if (status !== null && isNew(status)) return { kind: "running", status, already: false };
    const problem = readStartProblem(agenthubPaths(config.home).startProblemFile);
    if (problem !== null && Date.parse(problem.at) >= since)
      return { kind: "port_taken", port: problem.port };
    await context.system.sleep(pollMs);
  }
  return { kind: "failed" };
}

// Starts Agent Hub in the background with no window, unless it runs or starts already.
export async function startAgentHub(context: CliContext, config: AppConfig): Promise<StartResult> {
  const status = await readLocalStatus(config.port);
  if (status !== null) return { kind: "running", status, already: true };
  const paths = agenthubPaths(config.home);
  const since = Date.now() - 1_000;
  // A supervisor that already runs starts the server by itself: a second one would only stop.
  if (!heldNow(paths.supervisorLockFile, context) && !heldNow(paths.lockFile, context)) {
    const launched = await startSupervisorInBackground(
      context.system.self,
      context.system.platform,
      context.env,
      context.system.spawn,
    ).catch(() => false);
    if (!launched) return { kind: "failed" };
  }
  return waitForStart(context, since, () => true);
}

// Asks a running Agent Hub to quit, and waits until it is gone.
export async function stopAgentHub(
  context: CliContext,
  config: AppConfig,
): Promise<"stopped" | "not_running" | "failed"> {
  if ((await readLocalStatus(config.port)) === null) return "not_running";
  if (!(await requestLocal(config.port, "quit"))) return "failed";
  const paths = agenthubPaths(config.home);
  for (let waited = 0; waited < stopWaitMs; waited += pollMs) {
    await context.system.sleep(pollMs);
    if ((await readLocalStatus(config.port, 1_000)) === null && !heldNow(paths.lockFile, context))
      return "stopped";
  }
  return "failed";
}

// Starts Agent Hub again: through its supervisor when it has one, else by a stop and a start.
// `config` names the port that it runs on now; the new start reads the stored settings.
export async function restartAgentHub(context: CliContext, config: AppConfig): Promise<StartResult> {
  const status = await readLocalStatus(config.port);
  if (status === null) return startAgentHub(context, readConfig(context.env));
  if (status.supervised) {
    const since = Date.now() - 1_000;
    if (!(await requestLocal(config.port, "restart"))) return { kind: "failed" };
    return waitForStart(context, since, (fresh) => fresh.startedAt !== status.startedAt);
  }
  if ((await stopAgentHub(context, config)) === "failed") return { kind: "failed" };
  return startAgentHub(context, readConfig(context.env));
}
