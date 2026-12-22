// How an engine gets ready: detect, install, login and validate. Each adapter describes its own
// setup in these words, so the page draws every engine the same way. Nothing here names a vendor.
import { z } from "zod";
import { defineEvent } from "./events.ts";
import { engineNames } from "./engine-names.ts";

export const EngineName = z.enum(engineNames);

// What went wrong, as a code: the page says it in the person's language. `detail` keeps the
// program's own words, for help.
export const setupProblems = [
  // The program is not on this computer.
  "not-installed",
  // The download or the login page could not be reached.
  "network",
  // The program cannot run on this system.
  "unsupported-system",
  // The code or key that the person pasted was refused.
  "wrong-code",
  // The login took too long and ended.
  "expired",
  // The program has no working login.
  "login",
  // The account reached its usage limit.
  "usage-limit",
  // An account that is paid by use has no money left.
  "no-credit",
  // The program did not answer in time.
  "timeout",
  // Anything else: see `detail`.
  "failed",
] as const;
export const SetupProblem = z.enum(setupProblems);
export type SetupProblem = z.infer<typeof SetupProblem>;

// Thrown by an adapter's setup. The feature sends the code and the detail to the page.
export class SetupError extends Error {
  constructor(
    readonly problem: SetupProblem,
    readonly detail = "",
  ) {
    super(detail === "" ? problem : `${problem}: ${detail}`);
  }
}

// Whether the vendor's program is ready.
export const EngineStatus = z.object({
  installed: z.boolean(),
  loggedIn: z.boolean(),
  version: z.string().nullable(),
});
export type EngineStatus = z.infer<typeof EngineStatus>;

export const InstallPhase = z.enum(["idle", "downloading", "installing", "checking", "done", "failed"]);
export type InstallPhase = z.infer<typeof InstallPhase>;

export const InstallState = z.object({
  phase: InstallPhase,
  // 0 to 100 when the program knows it, else null: the page then shows that the step is alive.
  percent: z.number().min(0).max(100).nullable(),
  problem: SetupProblem.optional(),
  detail: z.string().optional(),
});
export type InstallState = z.infer<typeof InstallState>;

// What an adapter reports while it installs: the phase and, when known, the percent.
export interface InstallProgress {
  readonly phase: "downloading" | "installing" | "checking";
  readonly percent: number | null;
}

// One choice of a login, such as "Claude account" or "OpenRouter key". `label` is a product name,
// the same in every language. `needs` tells the page what the choice will ask for.
export const LoginOption = z.object({
  id: z.string(),
  label: z.string(),
  needs: z.enum(["account", "key"]),
});
export type LoginOption = z.infer<typeof LoginOption>;

// Only web addresses: the page shows them as links.
const WebAddress = z.url({ protocol: /^https?$/ });

// One step of a guided login: the page draws it, and the person acts on it.
export const LoginStep = z.discriminatedUnion("step", [
  // No login runs.
  z.object({ step: z.literal("idle") }),
  // Pick one way to log in.
  z.object({ step: z.literal("choose"), options: z.array(LoginOption).min(1) }),
  // Open this address, on any device. `code`: a code to type on that page. `then`: "wait" when the
  // program notices the login by itself, "paste" when the page shows a code to paste back here.
  z.object({
    step: z.literal("open-url"),
    url: WebAddress,
    code: z.string().nullable(),
    // "this-computer" when the login finishes only in a browser on the computer that runs Agent Hub.
    where: z.enum(["any-device", "this-computer"]),
    then: z.enum(["wait", "paste"]),
    // Set when the last pasted code did not work: "wrong-code" to paste it again, "expired" when the
    // person needs a new code from the page.
    problem: SetupProblem.optional(),
  }),
  // Paste a key. `label` names the service, `url` is where to make one.
  z.object({
    step: z.literal("enter-key"),
    label: z.string(),
    url: WebAddress.nullable(),
    problem: SetupProblem.optional(),
  }),
  // The program works; nothing to do but wait. `where: "this-computer"`: the person finishes the
  // login in a browser that the program opened on the computer that runs Agent Hub.
  z.object({ step: z.literal("waiting"), where: z.enum(["any-device", "this-computer"]).optional() }),
  z.object({ step: z.literal("done") }),
  z.object({ step: z.literal("failed"), problem: SetupProblem, detail: z.string() }),
]);
export type LoginStep = z.infer<typeof LoginStep>;

// What the person gives to the current step.
export const LoginInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choose"), option: z.string().min(1) }),
  z.object({ kind: z.literal("code"), code: z.string().min(1).max(4000) }),
  z.object({ kind: z.literal("key"), key: z.string().min(1).max(4000) }),
]);
export type LoginInput = z.infer<typeof LoginInput>;

export const ValidateResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), problem: SetupProblem, detail: z.string() }),
]);
export type ValidateResult = z.infer<typeof ValidateResult>;

// One engine as the page sees it.
export const EngineInfo = z.object({
  name: EngineName,
  // False while Agent Hub has no adapter for it yet.
  available: z.boolean(),
  status: EngineStatus,
  install: InstallState,
  login: LoginStep,
});
export type EngineInfo = z.infer<typeof EngineInfo>;

export const EngineList = z.object({
  engines: z.array(EngineInfo),
  default: EngineName.nullable(),
});
export type EngineList = z.infer<typeof EngineList>;

export const DefaultEngine = z.object({ engine: EngineName.nullable() });
export type DefaultEngine = z.infer<typeof DefaultEngine>;

// Any change of one engine: its state, its install progress or its login step.
export const engineChanged = defineEvent("engines.changed", EngineInfo);
export const defaultEngineChanged = defineEvent("engines.default", DefaultEngine);

// A running login. The adapter shows each step through the `show` it got; the person's input comes
// in through `advance`, which the core calls only with an answer that fits the current step.
// `advance` resolves once it has shown the next step (at least `waiting`). A refused code or key
// shows the same step again with `problem: "wrong-code"`; a throw ends the login as failed. When
// the program ends before the login does, show a `failed` step. The core ends a login after 15
// minutes, and aborts the signal when the login ends.
export interface LoginFlow {
  readonly advance: (input: LoginInput) => Promise<void>;
}

// The setup half of an adapter. The core calls these; the adapter drives the vendor's program,
// which keeps its own login. Agent Hub never stores a credential.
export interface EngineSetup {
  // Whether the program is installed, its version, and whether it has a login. Quick: no turn.
  readonly detect: () => Promise<EngineStatus>;
  // Installs the program for this user, with no administrator rights. Throws a `SetupError`.
  readonly install: (progress: (update: InstallProgress) => void, signal: AbortSignal) => Promise<void>;
  // Starts a guided login. The flow ends with a `done` or `failed` step, or when the signal aborts.
  readonly login: (show: (step: LoginStep) => void, signal: AbortSignal) => LoginFlow;
  // Removes the program's login, so the person can log in with another account. Optional.
  readonly logout?: () => Promise<void>;
}
