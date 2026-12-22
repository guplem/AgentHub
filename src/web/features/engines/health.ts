// What is broken about the AIs. Pure, so tests reach it.
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";
import type { HealthProblem } from "../../app/feature.ts";
import { text } from "../../app/i18n/define.ts";
import { messages } from "./messages.ts";

// The product names, the same in every language.
export const engineProducts: Readonly<Record<EngineName, string>> = {
  "claude-code": "Claude",
  codex: "ChatGPT",
  antigravity: "Antigravity",
  pi: "Pi",
};

export const enginePath = (name?: EngineName): string =>
  name === undefined ? "/settings/engines" : `/settings/engines/${name}`;

export const isReady = (info: EngineInfo | undefined): boolean =>
  info !== undefined && info.available && info.status.installed && info.status.loggedIn;

// The AI that the agents use: the chosen one, or else the first one that is ready.
export const engineInUse = (
  list: readonly EngineInfo[] | null,
  defaultEngine: EngineName | null,
): EngineName | null => defaultEngine ?? list?.find(isReady)?.name ?? null;

// `chosen` holds the AI of all agents and the AI that single agents chose. With none chosen, any AI
// that is ready runs the agents.
export function engineProblems(
  list: readonly EngineInfo[],
  defaultEngine: EngineName | null,
  chosen: readonly EngineName[],
): HealthProblem[] {
  if (defaultEngine === null && !list.some(isReady))
    return [
      {
        id: "engines.none",
        area: "ai",
        title: text(messages, "healthNone"),
        text: text(messages, "healthNoneText"),
        action: text(messages, "healthNoneFix"),
        to: enginePath(),
      },
    ];
  const used = new Set([...(defaultEngine === null ? [] : [defaultEngine]), ...chosen]);
  return list
    .filter((info) => used.has(info.name) && !isReady(info))
    .map((info) => ({
      id: `engines.${info.name}`,
      area: "ai" as const,
      engine: info.name,
      title: text(messages, info.status.installed ? "healthLogin" : "healthMissing"),
      text: text(messages, "healthEngineText"),
      action: text(messages, info.status.installed ? "healthLoginFix" : "healthMissingFix"),
      values: { name: engineProducts[info.name] },
      to: enginePath(info.name),
    }));
}

// The engine in the address "/settings/engines/<name>", or null.
export function engineOfRoute(rest: string): EngineName | null {
  const name = rest.slice(1);
  return Object.hasOwn(engineProducts, name) ? (name as EngineName) : null;
}
