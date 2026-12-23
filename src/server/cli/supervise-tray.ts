// The tray icon of `agenthub supervise` on Windows, and in the menu bar of a Mac: it shows what the supervisor knows and what
// the server answers, and turns each menu choice into an action.
import { readConfig } from "../config.ts";
import { windowsSystemRoot } from "../platform/background.ts";
import { openInBrowser } from "../platform/browser.ts";
import { systemLineProcessStarter, type LineProcessStarter } from "../platform/line-process.ts";
import { nextFreePort, storePort } from "../platform/port.ts";
import { clearStartProblem } from "../platform/start-problem.ts";
import { systemLanguage } from "../platform/texts.ts";
import { menuBarCommand, startTray, trayCommand, type Tray, type TrayChoice } from "../platform/tray/tray.ts";
import type { TrayPhase } from "../platform/tray/view.ts";
import { isPortOpen } from "../profiles/store.ts";
import { agenthubPaths } from "../state/paths.ts";
import type { CliContext } from "./command.ts";
import { firstPage } from "./first-page.ts";
import { readOwnStatus } from "./lifecycle.ts";

const statusWaitMs = 4_000;
const portStartWaitMs = 90_000;
// A script that ends by itself starts again after a pause, a few times: never in a tight loop.
const trayRestartPauseMs = 5_000;
const trayRestarts = 3;
const trayHealthyMs = 60 * 60_000;

export interface TrayActions {
  readonly restart: () => void;
  readonly quit: () => void;
  readonly log: (message: string) => void;
}

// What the supervisor uses: the phase, and a close at the end.
export interface SupervisorTray {
  readonly setPhase: (phase: TrayPhase) => void;
  readonly close: () => Promise<void>;
}

function openPage(context: CliContext, port: number): void {
  void openInBrowser(context.system.platform, context.env, firstPage(context, port), context.system.spawn);
}

// "Use another address": the next free port after this one, stored, then a restart on it. The page
// opens at the new address once Agent Hub answers there, so the person sees where it moved. One at
// a time, and never while AGENTHUB_PORT fixes the port.
export function portChooser(
  context: CliContext,
  actions: TrayActions,
  isClosed: () => boolean,
): () => Promise<void> {
  let busy = false;
  return async () => {
    const config = readConfig(context.env);
    if (busy || config.portSource === "env") return;
    busy = true;
    try {
      const port = nextFreePort(config.port + 1, isPortOpen(agenthubPaths(config.home)));
      if (port === null) {
        actions.log(`No free port was found after ${String(config.port)}.`);
        return;
      }
      const paths = agenthubPaths(config.home);
      await storePort(paths.portFile, port);
      clearStartProblem(paths.startProblemFile);
      actions.log(`The person chose another port: ${String(port)}.`);
      actions.restart();
      const deadline = Date.now() + portStartWaitMs;
      while (Date.now() < deadline && !isClosed()) {
        if ((await readOwnStatus(context, { ...config, port }, 2_000)) !== null) {
          openPage(context, port);
          return;
        }
        await context.system.sleep(1_000);
      }
    } finally {
      busy = false;
    }
  };
}

// Shows the icon on Windows and macOS, and starts it again when the script ends by itself. Null elsewhere,
// or with AGENTHUB_TRAY=0.
export function startSupervisorTray(
  context: CliContext,
  actions: TrayActions,
  start: LineProcessStarter = systemLineProcessStarter,
): SupervisorTray | null {
  const mac = context.system.platform === "darwin";
  if ((!mac && context.system.platform !== "win32") || context.env["AGENTHUB_TRAY"] === "0") return null;
  const env = context.env;
  const paths = agenthubPaths(readConfig(env).home);
  const state: { tray: Tray | null; phase: TrayPhase; closed: boolean; restarts: number } = {
    tray: null,
    phase: { kind: "starting" },
    closed: false,
    restarts: 0,
  };
  // A function, so a check after an await reads a close that happened meanwhile.
  const isClosed = (): boolean => state.closed;
  const chooseAnotherPort = portChooser(context, actions, isClosed);
  const onChoice = (choice: TrayChoice): void => {
    if (choice === "open") openPage(context, readConfig(env).port);
    else if (choice === "restart") actions.restart();
    else if (choice === "quit") actions.quit();
    else {
      void chooseAnotherPort().catch((error: unknown) => {
        actions.log(`The port did not change: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
  };
  const show = (): void => {
    const tray = startTray({
      start,
      command: mac ? menuBarCommand() : trayCommand(windowsSystemRoot(env)),
      menuFirst: mac,
      cwd: paths.home,
      // No PSModulePath: one from PowerShell 7 breaks the modules of Windows PowerShell.
      environment: Object.fromEntries(
        Object.entries(env).filter(
          (entry): entry is [string, string] =>
            entry[1] !== undefined && entry[0].toUpperCase() !== "PSMODULEPATH",
        ),
      ),
      viewFile: paths.stateFile("tray-view"),
      language: systemLanguage(env),
      languageFixed: (env["AGENTHUB_LANG"] ?? "") !== "",
      canChangePort: readConfig(env).portSource !== "env",
      read: () => readOwnStatus(context, readConfig(env), statusWaitMs),
      onChoice,
      sleep: context.system.sleep,
      log: actions.log,
    });
    state.tray = tray;
    if (tray === null) return;
    tray.setPhase(state.phase);
    const startedAt = Date.now();
    void tray.ended
      .then(async () => {
        // An icon that ran for an hour earns its restarts back: an Explorer restart once a week
        // must not use them up.
        if (Date.now() - startedAt > trayHealthyMs) state.restarts = 0;
        if (isClosed() || state.restarts >= trayRestarts) return;
        state.restarts += 1;
        await context.system.sleep(trayRestartPauseMs);
        if (!isClosed()) show();
      })
      .catch((error: unknown) => {
        actions.log(
          `The tray icon did not start again: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  };
  show();
  return {
    setPhase: (phase) => {
      state.phase = phase;
      state.tray?.setPhase(phase);
    },
    close: async () => {
      state.closed = true;
      await state.tray?.close();
    },
  };
}
