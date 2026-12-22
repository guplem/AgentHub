import type { EngineName } from "../../shared/engine-port.ts";
import {
  SetupError,
  type EngineSetup,
  type EngineStatus,
  type LoginInput,
  type LoginStep,
} from "../../shared/engine-setup.ts";

// The scripted setup of the fake engine, so the setup screens can be built and captured with no
// real program. Each engine name shows another style of login:
// - claude-code: choose the account, open an address, then paste the code it shows.
// - codex: open an address and type a code there; the login then ends by itself.
// - antigravity: open an address; the login ends by itself.
// - pi: choose a provider, then paste its key, or log in with an account.
// A pasted code or key "wrong" is refused. The demo starts every engine ready.

export interface FakeSetupState {
  readonly installed: boolean;
  readonly loggedIn: boolean;
  // The next install fails with a network problem.
  readonly installFails?: boolean | undefined;
  // The next install stays at 50 percent, so a page can show a long wait.
  readonly installWaits?: boolean | undefined;
}

export interface FakeSetup extends EngineSetup {
  // Sets the scripted state, such as "not installed", for the demo and the captures.
  readonly reset: (state: FakeSetupState) => void;
}

export interface FakeSetupOptions {
  readonly delayMs: number;
  // When a login that ends by itself ends. Default: 4 seconds with a delay, so a person or a
  // capture sees the step; never with no delay, so a capture that runs with none still sees it.
  readonly selfFinishMs?: number | null;
}

const version = "1.0.0-fake";

function abortable(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new SetupError("failed", "Stopped."));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new SetupError("failed", "Stopped."));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

// Waits until the install is stopped, or the state is set again.
function untilStopped(signal: AbortSignal): Promise<void> {
  return abortable(signal, 24 * 60 * 60 * 1000);
}

export function createFakeSetup(name: EngineName, options: FakeSetupOptions): FakeSetup {
  let state: FakeSetupState = { installed: true, loggedIn: true };
  const step = options.delayMs;
  // A login that ends by itself waits long enough for a person, or a capture, to see the step.
  const selfFinishMs =
    options.selfFinishMs !== undefined ? options.selfFinishMs : options.delayMs > 0 ? 4000 : null;

  const detect = (): Promise<EngineStatus> =>
    Promise.resolve({
      installed: state.installed,
      loggedIn: state.installed && state.loggedIn,
      version: state.installed ? version : null,
    });

  const install: EngineSetup["install"] = async (progress, signal) => {
    for (const percent of [0, 25, 50, 75, 100]) {
      progress({ phase: "downloading", percent });
      if (percent === 50 && state.installWaits === true) await untilStopped(signal);
      await abortable(signal, step * 5);
    }
    if (state.installFails === true) {
      state = { ...state, installFails: false };
      throw new SetupError("network", "curl: (6) Could not resolve host: downloads.example.com");
    }
    progress({ phase: "installing", percent: null });
    await abortable(signal, step * 10);
    progress({ phase: "checking", percent: null });
    await abortable(signal, step * 5);
    state = { ...state, installed: true };
  };

  const login: EngineSetup["login"] = (show, signal) => {
    let finished = false;
    const send = (next: LoginStep): void => {
      if (finished || signal.aborted) return;
      if (next.step === "done" || next.step === "failed") finished = true;
      if (next.step === "done") state = { ...state, loggedIn: true };
      show(next);
    };
    const finishLater = (): void => {
      if (selfFinishMs === null) return;
      void abortable(signal, selfFinishMs).then(
        () => {
          send({ step: "done" });
        },
        () => undefined,
      );
    };
    const address = `https://login.example.com/${name}`;
    const pasteStep: LoginStep = {
      step: "open-url",
      url: address,
      code: null,
      then: "paste",
      where: "any-device",
    };
    const keyStep: LoginStep = { step: "enter-key", label: "OpenRouter", url: "https://openrouter.ai/keys" };
    let current: LoginStep;
    if (!state.installed) {
      current = { step: "failed", problem: "not-installed", detail: "" };
    } else if (name === "claude-code") {
      current = {
        step: "choose",
        options: [
          { id: "subscription", label: "Claude Pro / Max", needs: "account" },
          { id: "console", label: "Anthropic Console", needs: "account" },
        ],
      };
    } else if (name === "codex") {
      current = { step: "open-url", url: address, code: "ABCD-1234", then: "wait", where: "any-device" };
      finishLater();
    } else if (name === "antigravity") {
      current = { step: "open-url", url: address, code: null, then: "wait", where: "this-computer" };
      finishLater();
    } else {
      current = {
        step: "choose",
        options: [
          { id: "openrouter:api_key", label: "OpenRouter", needs: "key" },
          { id: "github-copilot:oauth", label: "GitHub Copilot", needs: "account" },
        ],
      };
    }
    queueMicrotask(() => {
      send(current);
    });

    const advance = async (input: LoginInput): Promise<void> => {
      if (finished) throw new SetupError("failed", "No login waits for an answer.");
      if (current.step === "choose" && input.kind === "choose") {
        if (name === "claude-code") current = pasteStep;
        else if (input.option === "openrouter:api_key") current = keyStep;
        else {
          current = { step: "open-url", url: address, code: null, then: "wait", where: "any-device" };
          finishLater();
        }
        send(current);
        return;
      }
      const given = input.kind === "code" ? input.code : input.kind === "key" ? input.key : null;
      const expects =
        current.step === "open-url" && current.then === "paste"
          ? "code"
          : current.step === "enter-key"
            ? "key"
            : null;
      if (given === null || expects !== input.kind)
        throw new SetupError("failed", "This step does not take that answer.");
      if (given.trim() === "wrong") {
        current = { ...current, problem: "wrong-code" } as LoginStep;
        send(current);
        return;
      }
      send({ step: "waiting" });
      await abortable(signal, step * 10).catch(() => undefined);
      send({ step: "done" });
    };
    return { advance };
  };

  return {
    detect,
    install,
    login,
    logout: () => {
      state = { ...state, loggedIn: false };
      return Promise.resolve();
    },
    reset: (next) => {
      state = next;
    },
  };
}
