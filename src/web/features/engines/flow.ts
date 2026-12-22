// What the engine screens show for an engine's state. Pure, so tests reach it.
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo, InstallState, SetupProblem } from "../../../shared/engine-setup.ts";

// The part of the setup that an engine needs next.
export type SetupPart = "unavailable" | "install" | "login" | "check";

const busyInstall = new Set<InstallState["phase"]>(["downloading", "installing", "checking"]);

export function installing(info: EngineInfo): boolean {
  return busyInstall.has(info.install.phase);
}

export function partOf(info: EngineInfo): SetupPart {
  if (!info.available) return "unavailable";
  if (installing(info) || !info.status.installed) return "install";
  const login = info.login.step;
  const loginRuns = login !== "idle" && login !== "done";
  if (loginRuns || !info.status.loggedIn) return "login";
  return "check";
}

// Replaces one engine in the list, as an `engines.changed` event gives it.
export function withEngine(list: readonly EngineInfo[], info: EngineInfo): EngineInfo[] {
  const found = list.some((item) => item.name === info.name);
  return found ? list.map((item) => (item.name === info.name ? info : item)) : [...list, info];
}

// The order of the cards: the simple ones first, Pi last.
export const engineOrder: readonly EngineName[] = ["claude-code", "codex", "antigravity", "pi"];

export function sorted(list: readonly EngineInfo[]): EngineInfo[] {
  return [...list].sort((a, b) => engineOrder.indexOf(a.name) - engineOrder.indexOf(b.name));
}

// The message keys of each engine and each problem, so a test checks that each one exists.
export const engineKeys = {
  "claude-code": { name: "claudeName", need: "claudeNeed" },
  codex: { name: "codexName", need: "codexNeed" },
  antigravity: { name: "antigravityName", need: "antigravityNeed" },
  pi: { name: "piName", need: "piNeed" },
} as const satisfies Record<EngineName, { name: string; need: string }>;

// The login choices that have their own words, by engine and option id. Any other choice shows its
// label, a product name, and whether it needs an account or a key.
export const optionKeys: Readonly<
  Partial<Record<EngineName, Readonly<Partial<Record<string, { name: OptionKey; note: OptionKey }>>>>>
> = {
  "claude-code": {
    subscription: { name: "claudeSubscription", note: "claudeSubscriptionNote" },
    console: { name: "claudeConsole", note: "claudeConsoleNote" },
  },
};
type OptionKey = "claudeSubscription" | "claudeSubscriptionNote" | "claudeConsole" | "claudeConsoleNote";

export const problemKeys = {
  "not-installed": "problemNotInstalled",
  network: "problemNetwork",
  "unsupported-system": "problemUnsupported",
  "wrong-code": "problemWrongCode",
  expired: "problemExpired",
  login: "problemLogin",
  "usage-limit": "problemUsageLimit",
  "no-credit": "problemNoCredit",
  timeout: "problemTimeout",
  failed: "problemFailed",
} as const satisfies Record<SetupProblem, string>;
