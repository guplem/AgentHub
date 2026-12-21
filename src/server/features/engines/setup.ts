import { engineNames, type EngineName, type EnginePort } from "../../../shared/engine-port.ts";
import {
  engineChanged,
  SetupError,
  type EngineInfo,
  type EngineStatus,
  type InstallState,
  type LoginInput,
  type LoginStep,
  type ValidateResult,
} from "../../../shared/engine-setup.ts";
import type { EngineRegistry } from "../../engine/registry.ts";
import type { EventBus } from "../../http/bus.ts";
import { HttpError } from "../../http/router.ts";
import { validateEngine, type ValidateOptions } from "./validate.ts";

// The setup state of every engine: its install progress and its login. It drives each adapter's
// setup, keeps the latest step, and tells the page about each change with `engines.changed`.

export interface SetupServiceOptions {
  readonly engines: EngineRegistry;
  readonly bus: EventBus;
  readonly validate?: Partial<ValidateOptions>;
}

interface LoginRun {
  step: LoginStep;
  readonly controller: AbortController;
  advance: ((input: LoginInput) => Promise<void>) | null;
}

const idleInstall: InstallState = { phase: "idle", percent: null };
const missing: EngineStatus = { installed: false, loggedIn: false, version: null };
const busy = new Set<InstallState["phase"]>(["downloading", "installing", "checking"]);

function problemOf(error: unknown): { problem: SetupError["problem"]; detail: string } {
  if (error instanceof SetupError) return { problem: error.problem, detail: error.detail };
  return { problem: "failed", detail: error instanceof Error ? error.message : String(error) };
}

export interface SetupService {
  readonly info: (name: EngineName) => Promise<EngineInfo>;
  readonly list: () => Promise<EngineInfo[]>;
  // Starts the install and answers at once; the progress comes as events.
  readonly install: (name: EngineName) => InstallState;
  readonly startLogin: (name: EngineName) => LoginStep;
  readonly advanceLogin: (name: EngineName, input: LoginInput) => Promise<LoginStep>;
  readonly cancelLogin: (name: EngineName) => void;
  readonly validate: (name: EngineName) => Promise<ValidateResult>;
  // Drops the install and login state of one engine, after the demo reset it.
  readonly forget: (name: EngineName) => Promise<EngineInfo>;
  readonly stop: () => void;
}

export function createSetupService(options: SetupServiceOptions): SetupService {
  const { engines, bus } = options;
  const installs = new Map<EngineName, InstallState>();
  const installAborts = new Map<EngineName, AbortController>();
  const logins = new Map<EngineName, LoginRun>();

  const port = (name: EngineName): EnginePort => {
    const engine = engines.get(name);
    if (engine === null) throw new HttpError(404, "Agent Hub cannot use this engine yet.");
    return engine;
  };

  // The last detected status: a progress step reuses it, so the program is not asked each time.
  const statuses = new Map<EngineName, EngineStatus>();

  const info = async (name: EngineName, fresh = true): Promise<EngineInfo> => {
    const engine = engines.get(name);
    let status = statuses.get(name) ?? missing;
    if (engine !== null && (fresh || !statuses.has(name))) {
      status = await engine.setup.detect().catch(() => missing);
      statuses.set(name, status);
    }
    return {
      name,
      available: engine !== null,
      status,
      install: installs.get(name) ?? idleInstall,
      login: logins.get(name)?.step ?? { step: "idle" },
    };
  };

  // Asks the program again only when a step may have changed its state.
  const changed = async (name: EngineName): Promise<void> => {
    const install = installs.get(name)?.phase;
    const login = logins.get(name)?.step.step;
    const fresh = install === "done" || install === "failed" || login === "done" || login === "failed";
    bus.publish(engineChanged, await info(name, fresh));
  };

  const setInstall = (name: EngineName, state: InstallState): void => {
    installs.set(name, state);
    void changed(name);
  };

  const install = (name: EngineName): InstallState => {
    const engine = port(name);
    const current = installs.get(name) ?? idleInstall;
    if (busy.has(current.phase)) return current;
    const controller = new AbortController();
    installAborts.set(name, controller);
    const first: InstallState = { phase: "downloading", percent: null };
    setInstall(name, first);
    void engine.setup
      .install((update) => {
        if (!controller.signal.aborted) setInstall(name, { phase: update.phase, percent: update.percent });
      }, controller.signal)
      .then(
        () => {
          setInstall(name, { phase: "done", percent: 100 });
        },
        (error: unknown) => {
          setInstall(name, { phase: "failed", percent: null, ...problemOf(error) });
        },
      )
      .finally(() => {
        if (installAborts.get(name) === controller) installAborts.delete(name);
      });
    return first;
  };

  const cancelLogin = (name: EngineName): void => {
    const run = logins.get(name);
    if (run === undefined) return;
    run.controller.abort();
    logins.delete(name);
    void changed(name);
  };

  const startLogin = (name: EngineName): LoginStep => {
    const engine = port(name);
    cancelLogin(name);
    const controller = new AbortController();
    const run: LoginRun = { step: { step: "waiting" }, controller, advance: null };
    logins.set(name, run);
    const show = (step: LoginStep): void => {
      if (logins.get(name) !== run) return;
      run.step = step;
      void changed(name);
    };
    try {
      run.advance = engine.setup.login(show, controller.signal).advance;
    } catch (error) {
      run.step = { step: "failed", ...problemOf(error) };
    }
    void changed(name);
    return run.step;
  };

  const advanceLogin = async (name: EngineName, input: LoginInput): Promise<LoginStep> => {
    port(name);
    const run = logins.get(name);
    if (
      run?.advance === undefined ||
      run.advance === null ||
      run.step.step === "done" ||
      run.step.step === "failed"
    ) {
      throw new HttpError(409, "No login waits for an answer. Start the login again.");
    }
    try {
      await run.advance(input);
    } catch (error) {
      if (logins.get(name) === run) {
        run.step = { step: "failed", ...problemOf(error) };
        void changed(name);
      }
    }
    return run.step;
  };

  const validate = async (name: EngineName): Promise<ValidateResult> =>
    validateEngine(port(name), options.validate);

  return {
    info,
    list: (): Promise<EngineInfo[]> => Promise.all(engineNames.map((name) => info(name))),
    install,
    startLogin,
    advanceLogin,
    cancelLogin,
    validate,
    forget: async (name: EngineName): Promise<EngineInfo> => {
      installAborts.get(name)?.abort();
      installAborts.delete(name);
      installs.delete(name);
      cancelLogin(name);
      const fresh = await info(name);
      bus.publish(engineChanged, fresh);
      return fresh;
    },
    stop: (): void => {
      for (const controller of installAborts.values()) controller.abort();
      for (const run of logins.values()) run.controller.abort();
      installAborts.clear();
      logins.clear();
    },
  };
}
