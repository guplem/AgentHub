// What the entry in the Start menu does (`agenthub launch`): one tab opens for each choice of the
// person, with Agent Hub in it, or with the page that says why it does not run (`launch-page.ts`).
import { existsSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { readConfig } from "../config.ts";
import { openInBrowser } from "../platform/browser.ts";
import { exitCodes } from "../platform/exit-codes.ts";
import { runningInstancePid } from "../platform/instance-lock.ts";
import { isPortFree, nextFreePort, storePort } from "../platform/port.ts";
import { clearStartProblem } from "../platform/start-problem.ts";
import { isPortOpen } from "../profiles/store.ts";
import { busyCodes } from "../state/files.ts";
import { agenthubHome, agenthubPaths } from "../state/paths.ts";
import type { CliContext } from "./command.ts";
import { serveLaunchPage, type LaunchAction, type LaunchState } from "./launch-page.ts";
import { firstPage } from "./first-page.ts";
import { lookAtPort } from "./launch-look.ts";
import { restartAgentHub, runsHere, startAgentHub, type StartResult } from "./lifecycle.ts";

// A start that is slower than this shows the page, so that the person sees that something happens.
const slowMs = 6_000;
// The page stays this long for a person who went away before they chose.
const pageLifeMs = 60 * 60_000;
// The browser still loads the icon of the last page.
const lastAnswerMs = 1_000;
// A double click runs the entry twice within this time.
const doubleClickMs = 1_500;
// A claim older than this is left from a crash: nothing opened by then.
const claimMs = 60_000;
const guardAttempts = 20;
const guardPauseMs = 25;

export interface LaunchTimes {
  readonly slowMs?: number;
  readonly pageLifeMs?: number;
}

const idle = "0";

function launchClaim(env: CliContext["env"]): string {
  return agenthubPaths(agenthubHome(env)).stateFile("launch");
}

// Ends each launch that still shows its page.
export function endLaunches(env: CliContext["env"]): void {
  try {
    rmSync(launchClaim(env), { force: true });
  } catch {
    // The page ends by itself later.
  }
}

// Only one launch at a time opens a tab. True when this one may. The file stays, to know when the
// last one opened.
export function claimLaunch(
  file: string,
  system: Pick<CliContext["system"], "pid" | "isProcessAlive">,
  now: number = Date.now(),
  makeGuard: (path: string) => void = (path) => {
    writeFileSync(path, "", { flag: "wx" });
  },
): boolean {
  mkdirSync(dirname(file), { recursive: true });
  // Two clicks can look at the claim at the same moment. Only the one that makes this file goes on.
  const guard = `${file}.taking`;
  try {
    if (Math.abs(now - statSync(guard).mtimeMs) > claimMs) rmSync(guard, { force: true });
  } catch {
    // No other launch looks at it.
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      makeGuard(guard);
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (code === "EEXIST") return false;
      // Windows refuses a file that the other launch deletes at this moment.
      if (attempt >= guardAttempts || !busyCodes.has(code)) throw error;
      Bun.sleepSync(guardPauseMs);
    }
  }
  try {
    if (isClaimed(file, system, now)) return false;
    writeFileSync(file, String(system.pid));
    return true;
  } finally {
    rmSync(guard, { force: true });
  }
}

function isClaimed(file: string, system: Pick<CliContext["system"], "isProcessAlive">, now: number): boolean {
  try {
    // The file time can be a moment ahead of the clock, and a clock that went back never blocks.
    const age = Math.abs(now - statSync(file).mtimeMs);
    const holder = readFileSync(file, "utf8").trim();
    if (holder === idle) return age < doubleClickMs;
    return system.isProcessAlive(Number(holder)) && age < claimMs;
  } catch {
    return false;
  }
}

function endClaim(file: string): void {
  try {
    // An uninstall can have taken it away: it must not come back.
    if (existsSync(file)) writeFileSync(file, idle);
  } catch {
    // The claim ends by its age.
  }
}

function stateOf(context: CliContext, result: StartResult): LaunchState {
  if (result.kind === "running") return { kind: "ready", url: firstPage(context, result.status.port) };
  if (result.kind === "failed") return { kind: "failed" };
  return { kind: "port_taken", port: result.port, fixed: readConfig(context.env).portSource === "env" };
}

// The person chose another address, as in the tray: the next free port, kept from now on. The page can
// be old: when Agent Hub can start by now, its address stays.
async function useNextPort(context: CliContext): Promise<StartResult> {
  const config = readConfig(context.env);
  if (isPortFree(config.port) || (await runsHere(context, config))) {
    clearStartProblem(agenthubPaths(config.home).startProblemFile);
    return startAgentHub(context, config);
  }
  const port =
    config.portSource === "env"
      ? null
      : nextFreePort(config.port + 1, isPortOpen(agenthubPaths(config.home)));
  if (port === null) return { kind: "failed" };
  const paths = agenthubPaths(config.home);
  await storePort(paths.portFile, port);
  clearStartProblem(paths.startProblemFile);
  return restartAgentHub(context, config);
}

// Waits for the first of the two. The timer goes at the end: it would keep this process alive.
async function atMost(work: Promise<unknown>, ms: number): Promise<void> {
  const time = Promise.withResolvers<null>();
  const timer = setTimeout(() => {
    time.resolve(null);
  }, ms);
  await Promise.race([work, time.promise]);
  clearTimeout(timer);
}

// Settles when an uninstall took the claim away (`agenthub service remove`): Windows removes no
// program that runs, and a person can leave the page of a problem open.
function untilRemoved(removed: () => boolean): {
  readonly gone: Promise<unknown>;
  readonly stop: () => void;
} {
  const gone = Promise.withResolvers<null>();
  const timer = setInterval(() => {
    if (removed()) gone.resolve(null);
  }, 1_000);
  return {
    gone: gone.promise,
    stop: () => {
      clearInterval(timer);
    },
  };
}

// Opens Agent Hub, or the page that says what is wrong. `log` tells what happened: this command has
// no window.
export async function launch(
  given: CliContext,
  log: (text: string) => void,
  times: LaunchTimes = {},
): Promise<number> {
  const claim = launchClaim(given.env);
  let claimed = true;
  try {
    if (!claimLaunch(claim, given.system)) {
      log("Agent Hub is being opened already, so this launch ends.");
      return exitCodes.clean;
    }
  } catch (error) {
    // Such as a full disk. The start says what is wrong; two tabs are better than none.
    claimed = false;
    log(`The launch could not write its claim: ${String(error)}`);
  }
  const removed = (): boolean => claimed && !existsSync(claim);
  // An uninstall also ends a start that still waits, before it starts Agent Hub again.
  const context: CliContext = {
    ...given,
    system: {
      ...given.system,
      sleep: async (ms) => {
        await given.system.sleep(ms);
        if (removed()) throw new Error("an uninstall ended this launch");
      },
    },
  };
  const now: { state: LaunchState } = { state: { kind: "starting" } };
  const work = async (start: () => Promise<StartResult>): Promise<void> => {
    now.state = { kind: "starting" };
    try {
      now.state = stateOf(context, await start());
    } catch (error) {
      log(`Agent Hub did not start: ${error instanceof Error ? error.message : String(error)}`);
      now.state = { kind: "failed" };
    }
    log(`The launch found Agent Hub: ${now.state.kind}.`);
  };
  const start = (): Promise<StartResult> => startAgentHub(context, readConfig(context.env));
  const act = (action: LaunchAction): void => {
    // A second click on a button, while the first one works.
    if (now.state.kind === "starting") return;
    void work(action === "port" ? () => useNextPort(context) : start);
  };
  const open = async (url: string): Promise<boolean> => {
    const { platform, spawn } = context.system;
    const opened = await openInBrowser(platform, context.env, url, spawn);
    log(opened ? `Opened a tab: ${url}` : `The browser did not open: ${url}`);
    return opened;
  };

  await atMost(work(start), times.slowMs ?? slowMs);
  if (removed()) return exitCodes.clean;
  if (now.state.kind === "ready") {
    const opened = await open(now.state.url);
    endClaim(claim);
    return opened ? exitCodes.clean : exitCodes.crash;
  }
  if (now.state.kind === "starting") {
    const { port, home } = readConfig(context.env);
    void lookAtPort(port, runningInstancePid(agenthubPaths(home).lockFile, context.system)).then(log);
  }
  const page = serveLaunchPage({
    state: () => now.state,
    act,
    icon: context.webFiles?.["/assets/icons/icon-192.png"],
  });
  try {
    const opened = await open(page.url);
    endClaim(claim);
    if (!opened) return exitCodes.crash;
    const uninstall = untilRemoved(removed);
    await atMost(Promise.race([page.finished, uninstall.gone]), times.pageLifeMs ?? pageLifeMs);
    uninstall.stop();
    await Bun.sleep(lastAnswerMs);
    return exitCodes.clean;
  } finally {
    await page.stop();
  }
}
