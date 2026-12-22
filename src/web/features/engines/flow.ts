// What the engine screens show for an engine's state. Pure, so tests reach it.
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo, InstallState, LoginOption, SetupProblem } from "../../../shared/engine-setup.ts";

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

// What a row says about an AI on this computer.
export function stateKey(
  info: EngineInfo,
  defaultEngine: EngineName | null,
): "soon" | "inUse" | "ready" | "needsLogin" | "needsSetup" {
  const part = partOf(info);
  if (part === "unavailable") return "soon";
  if (part === "check") return info.name === defaultEngine ? "inUse" : "ready";
  return part === "login" ? "needsLogin" : "needsSetup";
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
  pi: {
    "openrouter:api_key": { name: "openRouter", note: "openRouterNote" },
  },
};
type NoteKey = OptionKey | "withAccount" | "withKey";
type OptionKey =
  | "claudeSubscription"
  | "claudeSubscriptionNote"
  | "claudeConsole"
  | "claudeConsoleNote"
  | "openRouter"
  | "openRouterNote";

// The login choices to show first, and the ones behind "More ways to sign in". The first ones are for
// the account that most people have. With none of them, every choice shows.
export function loginChoices(
  engine: EngineName,
  options: readonly LoginOption[],
): { readonly first: readonly LoginOption[]; readonly more: readonly LoginOption[] } {
  const usual = engine === "claude-code" ? /^subscription$/ : engine === "pi" ? /^openrouter\b/ : /^/;
  const first = options.filter((option) => usual.test(option.id));
  return first.length === 0
    ? { first: options, more: [] }
    : { first, more: options.filter((option) => !usual.test(option.id)) };
}

// The words under a login choice, or null when none fit. A program can ask a second question, such as
// a region: those answers are no accounts, and only the first list names a service and a way.
export function optionNote(engine: EngineName, option: LoginOption): NoteKey | null {
  const own = optionKeys[engine]?.[option.id];
  if (own !== undefined) return own.note;
  if (option.id.endsWith(":api_key")) return "withKey";
  return option.id.endsWith(":oauth") ? "withAccount" : null;
}

// The program's own words, or null when they only repeat what the page says.
export function extraDetail(said: string, detail: string | undefined): string | null {
  const plain = (text: string): string =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const words = plain(detail ?? "");
  return words === "" || plain(said).includes(words) ? null : (detail ?? "").trim();
}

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

// The AIs to show first in the settings, and the ones behind "More options".
export function listed(
  list: readonly EngineInfo[],
  used: EngineName | null,
): { readonly first: readonly EngineInfo[]; readonly more: readonly EngineInfo[] } {
  const expert = (info: EngineInfo): boolean => info.name === "pi" && info.name !== used;
  return { first: list.filter((info) => !expert(info)), more: list.filter(expert) };
}
