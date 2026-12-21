// The Claude Code login from the page, with an Anthropic Console account (billed by API use).
// `claude auth login --console` prints a login address and waits. The person opens it on any
// device, logs in on Anthropic's page, and pastes the code that page shows; or, on this computer,
// the browser finishes the login by itself. The program keeps the key: Agent Hub never sees it.
// Anthropic's terms do not let a third-party program offer a Claude subscription login, so this
// flow never asks for one. Adapted from Eva's Claude login (guplem/eva, MIT).
import type { LoginFlow, LoginStep } from "../../../shared/engine-setup.ts";
import type { TerminalProcess, TerminalStarter } from "../../platform/terminal.ts";
import { screenOf, type Screen } from "../../platform/terminal-screen.ts";

export interface ConsoleLoginOptions {
  readonly start: TerminalStarter;
  readonly program: string | null;
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
  // Whether the program has a usable login now, after it ended.
  readonly loggedIn: () => Promise<boolean>;
  // The longest wait for the address, and for the end after a code.
  readonly waitMs?: number;
  // The wait for the address; with none by then, the person finishes in this computer's browser.
  readonly addressMs?: number;
  // The pause between the code and the Enter key: claude reads a fast write as a paste, and an
  // Enter inside a paste becomes a line break.
  readonly enterPauseMs?: number;
}

const lifetimeMs = 15 * 60_000;
const addressPattern = /https:\/\/\S*oauth\/authorize\S*/;
// After a refused code, claude waits on this line.
const refusedPattern = /press\s+enter\s+to\s+retry|invalid\s+code|code\s+(?:was\s+)?(?:invalid|expired)/i;

// The login address on the screen. A terminal link keeps the whole address, even where the
// screen breaks it, so the newest link comes first; the lines that the new output wrote come next.
function addressOf(screen: Screen): string | null {
  const link = screen.links.findLast((target) => addressPattern.test(target));
  return link ?? addressPattern.exec(screen.fresh.join("\n"))?.[0] ?? null;
}

function lastWords(terminal: TerminalProcess): string {
  const lines = screenOf(terminal.output(), 0)
    .text.split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^\*{3,}/.test(line));
  return (lines.at(-1) ?? "").slice(0, 300);
}

type Wait<T> = T | "exited" | "timeout";

// Waits until `read` finds something on the screen of the output after `from`, the program ends,
// or the wait ends.
function waitFor<T>(
  terminal: TerminalProcess,
  read: (screen: Screen) => T | null,
  waitMs: number,
  from = 0,
): Promise<Wait<T>> {
  return new Promise((resolve) => {
    let finished = false;
    const done = (value: Wait<T>): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      unsubscribe();
      resolve(value);
    };
    const check = (): void => {
      const output = terminal.output();
      const found = read(screenOf(output, output.length - (terminal.received() - from)));
      if (found !== null) done(found);
    };
    const timer = setTimeout(() => {
      done("timeout");
    }, waitMs);
    const unsubscribe = terminal.onOutput(check);
    void terminal.exited.then(() => {
      check();
      done("exited");
    });
    check();
  });
}

export function startConsoleLogin(
  options: ConsoleLoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): LoginFlow {
  const waitMs = options.waitMs ?? 60_000;
  const failed = (problem: "not-installed" | "failed" | "timeout", detail = ""): void => {
    show({ step: "failed", problem, detail });
  };
  if (options.program === null) {
    queueMicrotask(() => {
      failed("not-installed");
    });
    return { advance: () => Promise.resolve() };
  }
  let terminal: TerminalProcess;
  try {
    terminal = options.start([options.program, "auth", "login", "--console"], {
      cwd: options.cwd,
      environment: options.environment,
      timeoutMs: lifetimeMs,
    });
  } catch (error) {
    queueMicrotask(() => {
      failed("failed", error instanceof Error ? error.message : String(error));
    });
    return { advance: () => Promise.resolve() };
  }
  signal.addEventListener(
    "abort",
    () => {
      terminal.stop();
    },
    { once: true },
  );
  let address = "";
  let waitingForCode = false;

  // The program ended: a login in the browser on this computer finishes it by itself.
  const ended = async (): Promise<void> => {
    if (await options.loggedIn()) show({ step: "done" });
    else failed("failed", lastWords(terminal));
  };
  void terminal.exited.then(() => {
    if (!signal.aborted && waitingForCode) void ended();
  });

  // Only the output after `from` counts, so a retry never shows the old address.
  const showAddress = async (problem?: "wrong-code", from = 0): Promise<void> => {
    const old = address;
    const found = await waitFor(
      terminal,
      (screen) => {
        const next = addressOf(screen);
        return next === old ? null : next;
      },
      problem === undefined ? (options.addressMs ?? 20_000) : waitMs,
      from,
    );
    if (signal.aborted) return;
    if (found === "timeout" && problem === undefined) {
      // No address to show, such as with no terminal on Windows: claude then opens the browser of
      // this computer by itself, and ends when the person logged in there.
      waitingForCode = true;
      show({ step: "waiting", where: "this-computer" });
      return;
    }
    if (found === "timeout") {
      terminal.stop();
      failed("timeout", lastWords(terminal));
      return;
    }
    if (found === "exited") {
      await ended();
      return;
    }
    address = found;
    waitingForCode = true;
    show({
      step: "open-url",
      url: address,
      code: null,
      then: "paste",
      where: "any-device",
      ...(problem === undefined ? {} : { problem }),
    });
  };
  void showAddress();

  return {
    advance: async (input) => {
      if (input.kind !== "code") return;
      waitingForCode = false;
      show({ step: "waiting" });
      const from = terminal.received();
      terminal.write(input.code.trim());
      await Bun.sleep(options.enterPauseMs ?? 500);
      terminal.write("\r");
      const result = await waitFor(
        terminal,
        (screen) => (refusedPattern.test(screen.fresh.join("\n")) ? "refused" : null),
        waitMs,
        from,
      );
      if (signal.aborted) return;
      if (result === "refused") {
        // claude starts again after an Enter, with a new address.
        const retry = terminal.received();
        terminal.write("\r");
        await showAddress("wrong-code", retry);
        return;
      }
      if (result === "timeout") {
        terminal.stop();
        failed("timeout", lastWords(terminal));
        return;
      }
      await ended();
    },
  };
}
