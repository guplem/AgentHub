import type { Activity } from "../../platform/activity.ts";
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
  // The longest wait for a program's status. 10 seconds.
  readonly detectMs?: number;
  // A login ends as expired after this time. 15 minutes.
  readonly loginMs?: number;
  // An update waits while something here is at work.
  readonly activity?: Pick<Activity, "mark">;
}

interface LoginRun {
  step: LoginStep;
  advance: ((input: LoginInput) => Promise<void>) | null;
  // True while one answer is on its way: a second tap waits for the first.
  busy: boolean;
  // Stops the program's login and its time limit.
  readonly end: () => void;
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
  readonly logout: (name: EngineName) => Promise<EngineInfo>;
  // Asks every program again and tells the pages, such as after a turn whose login was refused.
  readonly recheck: () => Promise<void>;
  // Drops the install and login state of one engine, after the demo reset it.
  readonly forget: (name: EngineName) => Promise<EngineInfo>;
  readonly stop: () => void;
}

export function createSetupService(options: SetupServiceOptions): SetupService {
  const { engines, bus } = options;
  const detectMs = options.detectMs ?? 10_000;
  const loginMs = options.loginMs ?? 15 * 60_000;
  const installs = new Map<EngineName, InstallState>();
  const installAborts = new Map<EngineName, AbortController>();
  const logins = new Map<EngineName, LoginRun>();

  const work = (): (() => void) => options.activity?.mark("working") ?? ((): void => undefined);

  const port = (name: EngineName): EnginePort => {
    const engine = engines.get(name);
    if (engine === null) throw new HttpError(404, "Agent Hub cannot use this engine yet.");
    return engine;
  };

  // The last detected status: a progress step reuses it, so the program is not asked each time.
  const statuses = new Map<EngineName, EngineStatus>();

  // Asks the program, with a time limit: a program that hangs must not hang every screen.
  const detect = async (name: EngineName, engine: EnginePort): Promise<EngineStatus> => {
    const before = statuses.get(name);
    const known = before ?? missing;
    let tooLate = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<EngineStatus>((resolve) => {
      timer = setTimeout(() => {
        tooLate = true;
        resolve(known);
      }, detectMs);
    });
    // A slow computer may answer after the limit, such as right after it starts: the pages then
    // hear the answer, instead of a wrong "not installed".
    const asked = engine.setup.detect().then((status) => {
      statuses.set(name, status);
      if (tooLate) void info(name, false).then((late) => bus.publish(engineChanged, late));
      return status;
    });
    asked.catch(() => undefined);
    try {
      return await Promise.race([asked, late]);
    } catch {
      return known;
    } finally {
      clearTimeout(timer);
    }
  };

  const info = async (name: EngineName, fresh = true): Promise<EngineInfo> => {
    const engine = engines.get(name);
    let status = statuses.get(name) ?? missing;
    if (engine !== null && (fresh || !statuses.has(name))) status = await detect(name, engine);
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

  const install = (name: EngineName): InstallState => {
    const engine = port(name);
    const current = installs.get(name) ?? idleInstall;
    if (busy.has(current.phase)) return current;
    const controller = new AbortController();
    installAborts.set(name, controller);
    const rest = work();
    // Only the run that is still current may write: a stopped run says nothing more.
    const write = (state: InstallState): void => {
      if (controller.signal.aborted || installAborts.get(name) !== controller) return;
      installs.set(name, state);
      void changed(name);
    };
    const first: InstallState = { phase: "downloading", percent: null };
    write(first);
    void engine.setup
      .install((update) => {
        write({ phase: update.phase, percent: update.percent });
      }, controller.signal)
      .then(
        () => {
          write({ phase: "done", percent: 100 });
        },
        (error: unknown) => {
          write({ phase: "failed", percent: null, ...problemOf(error) });
        },
      )
      .finally(() => {
        rest();
        if (installAborts.get(name) === controller) installAborts.delete(name);
      });
    return first;
  };

  const cancelLogin = (name: EngineName): void => {
    const run = logins.get(name);
    if (run === undefined) return;
    run.end();
    logins.delete(name);
    void changed(name);
  };

  const startLogin = (name: EngineName): LoginStep => {
    const engine = port(name);
    cancelLogin(name);
    const controller = new AbortController();
    const rest = work();
    const deadline = setTimeout(() => {
      show({ step: "failed", problem: "expired", detail: "" });
    }, loginMs);
    const run: LoginRun = {
      step: { step: "waiting" },
      advance: null,
      busy: false,
      end: () => {
        clearTimeout(deadline);
        controller.abort();
        rest();
      },
    };
    logins.set(name, run);
    // A login that ended stays ended: a late step of the program changes nothing.
    function show(step: LoginStep): void {
      if (logins.get(name) !== run || ended(run.step)) return;
      run.step = step;
      if (ended(step)) run.end();
      void changed(name);
    }
    try {
      run.advance = engine.setup.login(show, controller.signal).advance;
    } catch (error) {
      show({ step: "failed", ...problemOf(error) });
    }
    void changed(name);
    return run.step;
  };

  const advanceLogin = async (name: EngineName, input: LoginInput): Promise<LoginStep> => {
    port(name);
    const run = logins.get(name);
    if (run?.advance === undefined || run.advance === null || ended(run.step)) {
      throw new HttpError(409, "No login waits for an answer. Start the login again.");
    }
    if (run.busy || !takes(run.step, input)) {
      throw new HttpError(409, "The login is not waiting for this answer.");
    }
    run.busy = true;
    try {
      await run.advance(input);
    } catch (error) {
      if (logins.get(name) === run) {
        run.step = { step: "failed", ...problemOf(error) };
        run.end();
        void changed(name);
      }
    } finally {
      run.busy = false;
    }
    return logins.get(name) === run ? run.step : { step: "idle" };
  };

  // A check whose login the service refused shows the login again.
  const validate = async (name: EngineName): Promise<ValidateResult> => {
    const engine = port(name);
    const rest = work();
    const result = await validateEngine(engine, options.validate).finally(rest);
    if (!result.ok && result.problem === "login") {
      cancelLogin(name);
      bus.publish(engineChanged, await info(name));
    }
    return result;
  };

  const logout = async (name: EngineName): Promise<EngineInfo> => {
    const engine = port(name);
    cancelLogin(name);
    try {
      await engine.setup.logout();
    } catch (error) {
      throw new HttpError(500, problemOf(error).detail);
    }
    const fresh = await info(name);
    bus.publish(engineChanged, fresh);
    return fresh;
  };

  return {
    info,
    list: (): Promise<EngineInfo[]> => Promise.all(engineNames.map((name) => info(name))),
    install,
    startLogin,
    advanceLogin,
    cancelLogin,
    validate,
    logout,
    recheck: async (): Promise<void> => {
      for (const name of engineNames)
        if (engines.get(name) !== null) bus.publish(engineChanged, await info(name));
    },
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
      for (const run of logins.values()) run.end();
      installAborts.clear();
      logins.clear();
    },
  };
}

function ended(step: LoginStep): boolean {
  return step.step === "done" || step.step === "failed";
}

// Whether the current step takes this kind of answer. Any other answer is refused, and the login
// goes on as it was.
function takes(step: LoginStep, input: LoginInput): boolean {
  switch (input.kind) {
    case "choose":
      return step.step === "choose" && step.options.some((option) => option.id === input.option);
    case "code":
      return step.step === "open-url" && step.then === "paste";
    case "key":
      return step.step === "enter-key";
  }
}
