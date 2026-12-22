// What the entry in the Start menu does (`agenthub launch`): one tab opens for each choice of the
// person, with Agent Hub in it, or with the page that says why it does not run (`launch-page.ts`).
import { readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { readConfig } from "../config.ts";
import { openInBrowser } from "../platform/browser.ts";
import { exitCodes } from "../platform/exit-codes.ts";
import { localUrl } from "../platform/local-server.ts";
import { isPortFree, nextFreePort, storePort } from "../platform/port.ts";
import { clearStartProblem } from "../platform/start-problem.ts";
import { agenthubHome, agenthubPaths } from "../state/paths.ts";
import type { CliContext } from "./command.ts";
import { serveLaunchPage, type LaunchAction, type LaunchState } from "./launch-page.ts";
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

export interface LaunchTimes {
  readonly slowMs?: number;
  readonly pageLifeMs?: number;
}

const idle = "0";

// Only one launch at a time opens a tab. True when this one may. The file stays, to know when the
// last one opened.
export function claimLaunch(
  file: string,
  system: Pick<CliContext["system"], "pid" | "isProcessAlive">,
  now: number = Date.now(),
): boolean {
  mkdirSync(dirname(file), { recursive: true });
  const take = (): boolean => {
    try {
      writeFileSync(file, String(system.pid), { flag: "wx" });
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw error;
    }
  };
  if (take()) return true;
  try {
    // The file time can be a moment ahead of the clock, and a clock that went back never blocks.
    const age = Math.abs(now - statSync(file).mtimeMs);
    const holder = readFileSync(file, "utf8").trim();
    const opened = holder === idle;
    // An empty file is a claim that is being written.
    const works = !opened && (holder === "" || system.isProcessAlive(Number(holder)));
    if (age < (opened ? doubleClickMs : works ? claimMs : 0)) return false;
  } catch {
    // Gone meanwhile.
  }
  rmSync(file, { force: true });
  return take();
}

function endClaim(file: string): void {
  try {
    writeFileSync(file, idle);
  } catch {
    // The claim ends by its age.
  }
}

function stateOf(context: CliContext, result: StartResult): LaunchState {
  if (result.kind === "running") return { kind: "ready", url: localUrl(result.status.port) };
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
  const port = config.portSource === "env" ? null : nextFreePort(config.port + 1);
  if (port === null) return { kind: "failed" };
  const paths = agenthubPaths(config.home);
  await storePort(paths.portFile, port);
  clearStartProblem(paths.startProblemFile);
  return restartAgentHub(context, config);
}

// Opens Agent Hub, or the page that says what is wrong. `log` tells what happened: this command has
// no window.
export async function launch(
  context: CliContext,
  log: (text: string) => void,
  times: LaunchTimes = {},
): Promise<number> {
  const claim = agenthubPaths(agenthubHome(context.env)).stateFile("launch");
  if (!claimLaunch(claim, context.system)) {
    log("Agent Hub is being opened already, so this launch ends.");
    return exitCodes.clean;
  }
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

  await Promise.race([work(start), Bun.sleep(times.slowMs ?? slowMs)]);
  if (now.state.kind === "ready") {
    const opened = await open(now.state.url);
    endClaim(claim);
    return opened ? exitCodes.clean : exitCodes.crash;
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
    await Promise.race([page.finished, Bun.sleep(times.pageLifeMs ?? pageLifeMs)]);
    await Bun.sleep(lastAnswerMs);
    return exitCodes.clean;
  } finally {
    await page.stop();
  }
}
