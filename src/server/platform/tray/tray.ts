// The Agent Hub icon in the Windows tray and in the menu bar of a Mac, adapted from Eva's tray (MIT). The start at login has no
// window, so this icon shows that Agent Hub runs, its state, and a menu. A script draws
// the icon; it is only a view: this file decides what it shows and what each choice does.
import type { DesktopStatus } from "../../../shared/desktop.ts";
import type { LineProcess, LineProcessStarter } from "../line-process.ts";
import { languages, type Language } from "../texts.ts";
import menuBarScript from "./menu-bar.jxa" with { type: "text" };
import trayScript from "./tray.ps1" with { type: "text" };
import { trayView, type TrayPhase } from "./view.ts";

export type TrayChoice = "open" | "restart" | "port" | "quit";
const choices: readonly string[] = ["open", "restart", "port", "quit"];

// The command that runs the tray script. `-EncodedCommand` carries the script itself, so no file
// and no execution policy matter. `-Sta` is the thread model that WinForms needs. `-InputFormat
// None`: the script gets its views from a file, so PowerShell waits for no input. Hidden window.
export function trayCommand(systemRoot: string): string[] {
  const encoded = Buffer.from(trayScript, "utf16le").toString("base64");
  return [
    `${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
    "-NoProfile",
    "-NonInteractive",
    "-Sta",
    "-WindowStyle",
    "Hidden",
    "-InputFormat",
    "None",
    "-EncodedCommand",
    encoded,
  ];
}

// The same for the menu bar of a Mac. osascript comes with macOS, so nothing is downloaded or signed.
export function menuBarCommand(): string[] {
  return ["/usr/bin/osascript", "-l", "JavaScript", "-e", menuBarScript];
}

export interface TrayOptions {
  readonly start: LineProcessStarter;
  readonly command: readonly string[];
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
  // Where the newest view waits for the script.
  readonly viewFile: string;
  // The language until the script names the one of Windows; fixed when the person chose one.
  readonly language: Language;
  readonly languageFixed: boolean;
  // False when AGENTHUB_PORT fixes the port.
  readonly canChangePort: boolean;
  // True on a Mac (`TrayInput`).
  readonly menuFirst?: boolean;
  // The server's status, or null when it does not answer.
  readonly read: () => Promise<DesktopStatus | null>;
  readonly onChoice: (choice: TrayChoice) => void;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (message: string) => void;
}

export interface Tray {
  // Tells the icon what the supervisor knows.
  setPhase(phase: TrayPhase): void;
  // False after the script ended, by itself or by a close.
  alive(): boolean;
  // Removes the icon, and stops reading the server's status.
  close(): Promise<void>;
  // Settles when the script ends, by itself or by a close.
  readonly ended: Promise<void>;
}

// How often the icon reads the server's status while it runs.
export const trayPollMs = 5_000;
// After this many reads with no answer, about a minute, a start shows as "not answering".
export const startPolls = 12;
const trayCloseTimeoutMs = 5_000;

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function languageOf(line: string): Language | null {
  const tag = line.slice("lang:".length).trim().toLowerCase();
  return (languages as readonly string[]).includes(tag) ? (tag as Language) : null;
}

// Shows the icon. Returns null when it cannot start: Agent Hub keeps running without it.
export function startTray(options: TrayOptions): Tray | null {
  let child: LineProcess;
  try {
    child = options.start(options.command, {
      cwd: options.cwd,
      environment: options.environment,
      lineFile: options.viewFile,
    });
  } catch (error) {
    options.log(`The tray icon did not start: ${reasonOf(error)}`);
    return null;
  }
  const state: {
    phase: TrayPhase;
    // Each setPhase adds one, so a read that started before it never overwrites it.
    phaseCount: number;
    status: DesktopStatus | null;
    language: Language;
    shown: string;
    closed: boolean;
    ended: boolean;
  } = {
    phase: { kind: "starting" },
    phaseCount: 0,
    status: null,
    language: options.language,
    shown: "",
    closed: false,
    ended: false,
  };
  const show = (): void => {
    if (state.closed) return;
    const line = JSON.stringify(
      trayView({
        phase: state.phase,
        status: state.status,
        language: state.language,
        canChangePort: options.canChangePort,
        menuFirst: options.menuFirst === true,
      }),
    );
    // The same line again would only redraw the icon.
    if (line === state.shown) return;
    // A failed write keeps the old line as shown, so the next poll writes the view again.
    if (child.publish(line)) state.shown = line;
  };
  show();

  const ended = (async () => {
    try {
      for await (const line of child.lines) {
        if (line.startsWith("lang:")) {
          const language = languageOf(line);
          if (!options.languageFixed && language !== null) {
            state.language = language;
            show();
          }
          continue;
        }
        if (!choices.includes(line)) continue;
        // One failed choice must not end the icon.
        try {
          options.onChoice(line as TrayChoice);
        } catch (error) {
          options.log(`The tray menu choice ${line} failed: ${reasonOf(error)}`);
        }
      }
    } catch (error) {
      options.log(`The tray icon failed: ${reasonOf(error)}`);
    }
    state.ended = true;
    if (state.closed) return;
    // A script whose output ended may still show a frozen icon: it must go.
    await child.close(trayCloseTimeoutMs);
    await child.exited;
    const reason = child.stderrTail().trim();
    options.log(`The tray icon stopped${reason === "" ? "." : `: ${reason}`}`);
  })();

  // A function, so the loop reads an end that happens while it awaits.
  const isOver = (): boolean => state.closed || state.ended;
  void (async () => {
    // The reads with no answer since the last start.
    let unanswered = 0;
    while (!isOver()) {
      if (state.phase.kind === "starting" || state.phase.kind === "running") {
        const count = state.phaseCount;
        const status = await options.read().catch((error: unknown) => {
          options.log(`The tray icon could not read the status: ${reasonOf(error)}`);
          return null;
        });
        if (isOver()) return;
        if (count === state.phaseCount) {
          unanswered = status === null ? unanswered + 1 : 0;
          state.status = status;
          // The first answer shows that Agent Hub runs; a lost answer later shows that it hangs.
          if (status !== null || unanswered >= startPolls) state.phase = { kind: "running" };
          show();
        } else unanswered = 0;
      }
      // A view whose write failed, such as while the script read the file, goes again here, in
      // every phase: a lost "port taken" would hide the way out.
      show();
      await options.sleep(trayPollMs);
    }
  })();

  return {
    setPhase: (phase) => {
      state.phase = phase;
      state.phaseCount += 1;
      // A new start must not show the answer of the server before it.
      if (phase.kind !== "running") state.status = null;
      show();
    },
    alive: () => !isOver(),
    ended,
    close: async () => {
      state.closed = true;
      await child.close(trayCloseTimeoutMs);
    },
  };
}
