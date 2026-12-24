import type { Options } from "@anthropic-ai/claude-agent-sdk";
import type { TurnLevel } from "../../../shared/levels.ts";

// The names of families, so each always means the newest model. A conversation remembers its model, and
// not how hard it thinks: "default" takes back the small one. Nothing here changes the person's settings.
export function levelOptions(turn: TurnLevel | undefined): Pick<Options, "model" | "effort"> {
  if (turn === undefined) return {};
  if (turn.level === "basic") return { model: "haiku" };
  return {
    ...(turn.changed ? { model: "default" } : {}),
    ...(turn.level === "maximum" ? { effort: "xhigh" as const } : {}),
  };
}
