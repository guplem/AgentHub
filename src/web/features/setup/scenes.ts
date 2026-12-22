// The example that plays in the setup: a person asks, the agent answers, and a finished sheet lands.
import type { AgentColor } from "../../../shared/agent-colors.ts";
import type { IconName } from "../../app/ui/index.ts";

export const scenes = [
  { id: "class", icon: "graduation-cap", color: "blue" },
  { id: "recipes", icon: "chef-hat", color: "orange" },
  { id: "invoices", icon: "receipt", color: "purple" },
] as const satisfies readonly { id: string; icon: IconName; color: AgentColor }[];

export type Scene = (typeof scenes)[number];

// A wait starts with another example than the welcome screen, which shows the first one.
export const firstWait = 1;

// The scene of a turn, from 0. They take turns, so a long wait does not repeat at once.
export function sceneOf(turn: number): Scene {
  return scenes[turn % scenes.length] ?? scenes[0];
}
