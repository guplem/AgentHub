// Which question about the AI comes, by what is on this computer. Pure, so tests reach it.
import type { EngineName } from "../../../shared/engine-port.ts";
import type { EngineInfo } from "../../../shared/engine-setup.ts";

export type AiQuestion =
  // One AI is ready: use it.
  | { readonly ask: "use"; readonly engine: EngineInfo }
  // More than one is ready, or the person wants another one: pick from `first`. `more` waits behind a line.
  | {
      readonly ask: "which" | "other";
      readonly first: readonly EngineInfo[];
      readonly more: readonly EngineInfo[];
    }
  // None is ready: the ones that people know, and Antigravity for a person who has none.
  | { readonly ask: "known"; readonly first: readonly EngineInfo[]; readonly more: readonly EngineInfo[] };

// Pi is for experts, so it waits behind "More options".
const expert: readonly EngineName[] = ["pi"];

// `other`: the person does not want the ones that are ready. The list comes in the order of the rows.
export function aiQuestion(
  list: readonly EngineInfo[],
  isReady: (info: EngineInfo) => boolean,
  other: boolean,
): AiQuestion {
  const usable = list.filter((info) => info.available);
  const ready = usable.filter(isReady);
  const [first] = ready;
  if (!other && first !== undefined)
    return ready.length === 1 ? { ask: "use", engine: first } : { ask: "which", first: ready, more: [] };
  return {
    ask: first === undefined ? "known" : "other",
    first: usable.filter((info) => !expert.includes(info.name)),
    more: usable.filter((info) => expert.includes(info.name)),
  };
}

// Antigravity stands for "None yet" only while it is not on the computer.
export function isInstalled(list: readonly EngineInfo[], name: EngineName): boolean {
  return list.some((info) => info.name === name && info.status.installed);
}
