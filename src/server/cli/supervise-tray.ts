// The tray icon of `agenthub supervise` on Windows: it shows what the supervisor knows and what
// the server answers, and turns each menu choice into an action.
import { readConfig } from "../config.ts";
import { windowsSystemRoot } from "../platform/background.ts";
import { openInBrowser } from "../platform/browser.ts";
import { systemLineProcessStarter } from "../platform/line-process.ts";
import { localUrl, readLocalStatus } from "../platform/local-server.ts";
import { nextFreePort, storePort } from "../platform/port.ts";
import { clearStartProblem } from "../platform/start-problem.ts";
import { systemLanguage } from "../platform/texts.ts";
import { startTray, trayCommand, type Tray, type TrayChoice } from "../platform/tray/tray.ts";
import { agenthubPaths } from "../state/paths.ts";
import type { CliContext } from "./command.ts";

const statusWaitMs = 4_000;
const portStartWaitMs = 90_000;

export interface TrayActions {
  readonly restart: () => void;
  readonly quit: () => void;
  readonly log: (message: string) => void;
}

function openPage(context: CliContext, port: number): void {
  void openInBrowser(context.system.platform, context.env, localUrl(port), context.system.spawn);
}

// "Use another port": the next free port after this one, stored, then a restart on it. The page
// opens at the new address once Agent Hub answers there, so the person sees where it moved.
async function useAnotherPort(context: CliContext, actions: TrayActions): Promise<void> {
  const config = readConfig(context.env);
  const port = nextFreePort(config.port + 1);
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
  while (Date.now() < deadline) {
    if ((await readLocalStatus(port, 2_000)) !== null) {
      openPage(context, port);
      return;
    }
    await context.system.sleep(1_000);
  }
}

// Shows the icon on Windows. Null elsewhere, with AGENTHUB_TRAY=0, or when it cannot start.
export function startSupervisorTray(context: CliContext, actions: TrayActions): Tray | null {
  if (context.system.platform !== "win32" || context.env["AGENTHUB_TRAY"] === "0") return null;
  const env = context.env;
  const paths = agenthubPaths(readConfig(env).home);
  const onChoice = (choice: TrayChoice): void => {
    if (choice === "open") openPage(context, readConfig(env).port);
    else if (choice === "restart") actions.restart();
    else if (choice === "quit") actions.quit();
    else
      void useAnotherPort(context, actions).catch((error: unknown) => {
        actions.log(`The port did not change: ${error instanceof Error ? error.message : String(error)}`);
      });
  };
  return startTray({
    start: systemLineProcessStarter,
    command: trayCommand(windowsSystemRoot(env)),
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
    read: () => readLocalStatus(readConfig(env).port, statusWaitMs),
    onChoice,
    sleep: context.system.sleep,
    log: actions.log,
  });
}
