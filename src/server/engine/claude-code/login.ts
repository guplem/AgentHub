// The Claude Code login from the page. The person picks their account: a Claude subscription (Pro
// or Max) or the Anthropic Console (billed by use). Then the program's own `claude auth login`
// prints a login address and waits. The person opens it on any device, logs in on Anthropic's page,
// and pastes the code that page shows; or, on this computer, the browser finishes the login by
// itself. The program keeps the login: Agent Hub passes the code on, and never sees or stores a
// token. Adapted from Eva's Claude login (guplem/eva, MIT).
import type { LoginFlow, LoginOption, LoginStep } from "../../../shared/engine-setup.ts";
import type { TerminalProcess, TerminalStarter } from "../../platform/terminal.ts";
import { screenOf, type Screen } from "../../platform/terminal-screen.ts";

export interface ClaudeLoginOptions {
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
// What claude says about a refused code. 2.1 then ends; an older one waits for an Enter.
const refusedPattern =
  /press\s+enter\s+to\s+retry|invalid\s+code|code\s+(?:was\s+)?(?:invalid|expired)|code\s+wasn.t\s+accepted/i;

// The accounts to log in with, and the program's own flag for each. The page has its own words for
// each `id`; the label is for a page that has none.
const accounts: readonly (LoginOption & { readonly flag: string })[] = [
  { id: "subscription", label: "Claude Pro / Max", needs: "account", flag: "--claudeai" },
  { id: "console", label: "Anthropic Console", needs: "account", flag: "--console" },
];

// claude asks again when the text was no whole code, and the same login goes on. In a terminal it
// prints a new prompt line. The first prompt line stays out: the code itself echoes there, piece by
// piece. In pipes it prints only its words.
const promptPattern = /paste\s+code\s+here[^>]*>\s*$/i;
const againPattern = /look\s+like\s+the\s+full\s+code|web\s+address,\s+not\s+the\s+code/i;

// The login address on the screen, once it is whole: a complete terminal link, or a line that the
// program finished.
function addressOf(screen: Screen): string | null {
  const link = screen.links.findLast((target) => addressPattern.test(target));
  return link ?? addressPattern.exec(screen.drawn)?.[0] ?? null;
}

function verdictOf(screen: Screen): "refused" | "again" | null {
  const words = screen.fresh.join("\n");
  if (refusedPattern.test(words)) return "refused";
  const prompted = screen.fresh.slice(1).some((line) => promptPattern.test(line));
  return prompted || againPattern.test(words) ? "again" : null;
}

// The last line that says something. A line with the person's code never goes into an error.
function lastWords(terminal: TerminalProcess, code = ""): string {
  const lines = screenOf(terminal.output(), 0)
    .text.split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^\*{3,}/.test(line) && (code === "" || !line.includes(code)));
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

export function startClaudeLogin(
  options: ClaudeLoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): LoginFlow {
  const waitMs = options.waitMs ?? 60_000;
  const program = options.program;
  // Read at each use: a cancel can come at any wait.
  const cancelled = (): boolean => signal.aborted;
  const failed = (problem: "not-installed" | "failed" | "timeout", detail = ""): void => {
    if (!cancelled()) show({ step: "failed", problem, detail });
  };
  let flag = "";
  let terminal: TerminalProcess | null = null;
  let address = "";
  // True while the person acts: the program can then end by itself, from this computer's browser.
  let waitingForPerson = false;
  signal.addEventListener("abort", () => terminal?.stop(), { once: true });

  // Only a good end counts: an older login still shows as logged in after a new one failed.
  const ended = async (run: TerminalProcess, code?: string): Promise<void> => {
    try {
      if ((await run.exited) === 0 && (await options.loggedIn())) {
        if (!cancelled()) show({ step: "done" });
      } else failed("failed", lastWords(run, code));
    } catch (error) {
      // Nobody waits for this promise: an error here would end the server.
      failed("failed", error instanceof Error ? error.message : String(error));
    }
  };

  const askCode = (problem?: "wrong-code" | "expired"): void => {
    waitingForPerson = true;
    show({
      step: "open-url",
      url: address,
      code: null,
      then: "paste",
      where: "any-device",
      ...(problem === undefined ? {} : { problem }),
    });
  };

  // Starts the program and shows its address. A refused code is used up, so it needs a new start.
  const showAddress = async (problem?: "expired"): Promise<void> => {
    if (program === null || cancelled()) return;
    let run: TerminalProcess;
    try {
      run = options.start([program, "auth", "login", flag], {
        cwd: options.cwd,
        environment: options.environment,
        timeoutMs: lifetimeMs,
      });
    } catch (error) {
      failed("failed", error instanceof Error ? error.message : String(error));
      return;
    }
    terminal = run;
    void run.exited.then(() => {
      if (terminal === run && waitingForPerson) void ended(run);
    });
    const found = await waitFor(run, addressOf, options.addressMs ?? 20_000);
    if (cancelled()) return;
    if (found === "exited") {
      await ended(run);
      return;
    }
    if (found === "timeout") {
      // No address to show: claude opens the browser of this computer by itself, and ends when the
      // person logged in there.
      waitingForPerson = true;
      show({ step: "waiting", where: "this-computer" });
      return;
    }
    address = found;
    askCode(problem);
  };

  const sendCode = async (code: string): Promise<void> => {
    const run = terminal;
    if (run === null) return;
    waitingForPerson = false;
    show({ step: "waiting" });
    const from = run.received();
    run.write(code);
    await Bun.sleep(options.enterPauseMs ?? 500);
    run.write("\r");
    const result = await waitFor(run, verdictOf, waitMs, from);
    if (cancelled()) return;
    if (result === "refused") {
      run.stop();
      await showAddress("expired");
    } else if (result === "again") askCode("wrong-code");
    else if (result === "timeout") {
      run.stop();
      failed("timeout", lastWords(run, code));
    } else await ended(run, code);
  };

  queueMicrotask(() => {
    if (program === null) failed("not-installed");
    else if (!cancelled()) {
      show({ step: "choose", options: accounts.map(({ id, label, needs }) => ({ id, label, needs })) });
    }
  });

  return {
    advance: async (input) => {
      if (input.kind === "code") {
        await sendCode(input.code.trim());
        return;
      }
      const account = input.kind === "choose" ? accounts.find((each) => each.id === input.option) : undefined;
      if (account === undefined || flag !== "") return;
      flag = account.flag;
      show({ step: "waiting" });
      void showAddress();
    },
  };
}
