// Start, stop and restart a running Agent Hub from the command line. The commands `start`,
// `stop`, `restart`, `open` and `port` share these steps.
import { readConfig, type AppConfig } from "../config.ts";
import { hasSystemdUnit, systemdUnitName } from "../platform/autostart.ts";
import { startSupervisorInBackground } from "../platform/background.ts";
import { hasLaunchAgent, launchctlCommands, programPath } from "../platform/launchd.ts";
import { isLockFresh, runningInstancePid } from "../platform/instance-lock.ts";
import { readLocalStatus, requestLocal } from "../platform/local-server.ts";
import { readStartProblem } from "../platform/start-problem.ts";
import { isParked, sendSupervisorRequest } from "../platform/supervisor-request.ts";
import { agenthubPaths, type AgentHubPaths } from "../state/paths.ts";
import type { DesktopStatus } from "../../shared/desktop.ts";
import type { CliContext } from "./command.ts";
import { probe } from "../platform/probe.ts";

const pollMs = 250;
const loadAttempts = 8;
// A first start on a slow computer, with an antivirus that checks the new program, takes a while.
const startWaitMs = 90_000;
// The supervisor's own stop of the server is bounded by 15 s, then a hard stop.
const stopWaitMs = 45_000;
// How long a launched supervisor may take to take its lock: an antivirus can scan a new program
// for a long time at its first start.
const launchGraceMs = 60_000;
const unitRelaunchMs = 2_000;

export type StartResult =
  | { readonly kind: "running"; readonly status: DesktopStatus; readonly already: boolean }
  | { readonly kind: "port_taken"; readonly port: number }
  | { readonly kind: "failed" };

function heldNow(lockFile: string, context: CliContext): boolean {
  return runningInstancePid(lockFile, context.system) !== null && isLockFresh(lockFile, Date.now());
}

function supervisorRuns(paths: AgentHubPaths, context: CliContext): boolean {
  return heldNow(paths.supervisorLockFile, context);
}

// Another person on this computer can have an Agent Hub on the same port. It is not ours: this home
// must never open it, and for this home the port is taken.
function isOurs(status: DesktopStatus, paths: AgentHubPaths, context: CliContext): boolean {
  const holder = runningInstancePid(paths.lockFile, context.system);
  if (holder !== status.pid) probe(`not ours: lock ${String(holder)} status ${String(status.pid)}`);
  return holder === status.pid;
}

// True when the Agent Hub of this home answers on its port.
export async function runsHere(context: CliContext, config: AppConfig): Promise<boolean> {
  const status = await readLocalStatus(config.port);
  return status !== null && isOurs(status, agenthubPaths(config.home), context);
}

// Waits until the server answers on the port of the stored settings, a start problem appears, or
// nothing is left that could start it.
async function waitForStart(
  context: CliContext,
  since: number,
  isNew: (status: DesktopStatus) => boolean,
  // Something ran before this start, and it may be parked or on its way out after a Quit.
  ranBefore = false,
): Promise<StartResult> {
  const deadline = Date.now() + startWaitMs;
  let woken = false;
  // When this start launched the supervisor.
  let launchedAt = ranBefore ? null : since;
  while (Date.now() < deadline) {
    // The port can change while the supervisor waits, so read it again each time.
    const config = readConfig(context.env);
    const paths = agenthubPaths(config.home);
    const status = await readLocalStatus(config.port, 1_000);
    if (status !== null && isOurs(status, paths, context) && isNew(status))
      return { kind: "running", status, already: false };
    const problem = readStartProblem(paths.startProblemFile);
    if (problem !== null && Date.parse(problem.at) >= since)
      return { kind: "port_taken", port: problem.port };
    // A supervisor that parks after a taken port gets one restart request, also when it parks only
    // now: the request must not depend on who is faster.
    if (ranBefore && !woken && isParked(paths.supervisorRequests) && !heldNow(paths.lockFile, context)) {
      woken = true;
      await sendSupervisorRequest(paths.supervisorRequests, "restart");
    }
    const gone = !supervisorRuns(paths, context) && !heldNow(paths.lockFile, context);
    // systemd and launchd count a service that is still ending as started, and do nothing: they get the
    // start again. Elsewhere, a second launch would only make a second supervisor.
    const again =
      launchedAt === null ||
      ((hasUnit(context) || hasAgent(context)) && Date.now() - launchedAt > unitRelaunchMs);
    if (gone && again) {
      const first = launchedAt === null;
      await launchSupervisor(context, first).catch(() => false);
      launchedAt = Date.now();
    }
    if (gone && Date.now() - since > launchGraceMs) return { kind: "failed" };
    await context.system.sleep(pollMs);
  }
  return { kind: "failed" };
}

function hasUnit({ system }: CliContext): boolean {
  return system.platform === "linux" && hasSystemdUnit(system.userHome);
}

function hasAgent({ system }: CliContext): boolean {
  return system.platform === "darwin" && hasLaunchAgent(system.userHome);
}

// With a systemd unit or a LaunchAgent, the system starts the supervisor, so that it keeps track of it.
// `fresh`: the first launch of this start. A later one must not end a supervisor that is only slow.
async function launchSupervisor(context: CliContext, fresh: boolean): Promise<boolean> {
  const { system, env } = context;
  if (hasUnit(context)) {
    const command = ["systemctl", "--user", "start", systemdUnitName];
    return (await system.spawn(command, { detached: false, env })) === 0;
  }
  if (hasAgent(context)) {
    // Nothing runs now. launchd forgets what it holds from before, so that a changed entry counts. It
    // needs a moment for that, and refuses the entry meanwhile.
    const { unload, load, start } = launchctlCommands(system.userHome);
    if (fresh) await system.spawn(unload, { detached: false, env });
    else if ((await system.spawn(start, { detached: false, env })) === 0) return true;
    for (let attempt = 0; attempt < loadAttempts; attempt += 1) {
      if ((await system.spawn(load, { detached: false, env })) === 0) return true;
      await system.sleep(pollMs);
    }
    if ((await system.spawn(start, { detached: false, env })) === 0) return true;
    // Such as over SSH, with nobody signed in at the screen.
  }
  // An app that Spotlight opens gets only the folders of the system.
  const full =
    system.platform === "darwin" ? { ...env, PATH: programPath(env["PATH"] ?? "", system.userHome) } : env;
  return startSupervisorInBackground(system.self, system.platform, full, system.spawn);
}

// Starts Agent Hub in the background with no window. A supervisor that runs already, maybe
// waiting after a taken port, gets a restart request instead: a second one would only stop.
export async function startAgentHub(context: CliContext, config: AppConfig): Promise<StartResult> {
  const paths = agenthubPaths(config.home);
  const status = await readLocalStatus(config.port);
  if (status !== null && isOurs(status, paths, context)) return { kind: "running", status, already: true };
  const since = Date.now() - 1_000;
  // A server that is still starting must not restart: only a parked supervisor gets a request, which
  // waitForStart sends.
  const ranBefore = supervisorRuns(paths, context) || heldNow(paths.lockFile, context);
  if (!ranBefore) {
    probe("launching the supervisor");
    const launched = await launchSupervisor(context, true).catch(() => false);
    probe(`launched ${String(launched)}`);
    if (!launched) return { kind: "failed" };
  }
  return waitForStart(context, since, () => true, ranBefore);
}

// Stops Agent Hub and its supervisor, also while the supervisor waits after a crash, and waits
// until both are gone.
export async function stopAgentHub(
  context: CliContext,
  config: AppConfig,
): Promise<"stopped" | "not_running" | "failed"> {
  const paths = agenthubPaths(config.home);
  const answers = async (timeoutMs?: number): Promise<boolean> => {
    const status = await readLocalStatus(config.port, timeoutMs);
    return status !== null && isOurs(status, paths, context);
  };
  const answering = await answers();
  if (supervisorRuns(paths, context)) await sendSupervisorRequest(paths.supervisorRequests, "stop");
  else if (!answering) return "not_running";
  else if (!(await requestLocal(config.port, "quit"))) return "failed";
  const deadline = Date.now() + stopWaitMs;
  while (Date.now() < deadline) {
    await context.system.sleep(pollMs);
    const gone =
      !supervisorRuns(paths, context) && !heldNow(paths.lockFile, context) && !(await answers(1_000));
    if (gone) return "stopped";
  }
  return "failed";
}

// Starts Agent Hub again: through its supervisor when it has one, else by a stop and a start.
// `config` names the port that it runs on now; the new start reads the stored settings.
export async function restartAgentHub(context: CliContext, config: AppConfig): Promise<StartResult> {
  const status = await readLocalStatus(config.port);
  if (status === null || !isOurs(status, agenthubPaths(config.home), context))
    return startAgentHub(context, readConfig(context.env));
  if (status.supervised) {
    const since = Date.now() - 1_000;
    if (!(await requestLocal(config.port, "restart"))) return { kind: "failed" };
    return waitForStart(context, since, (fresh) => fresh.startedAt !== status.startedAt);
  }
  if ((await stopAgentHub(context, config)) === "failed") return { kind: "failed" };
  return startAgentHub(context, readConfig(context.env));
}
