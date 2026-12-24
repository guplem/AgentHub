import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Options } from "@anthropic-ai/claude-agent-sdk";
import type { TurnLevel } from "../../../shared/levels.ts";

// The model that the person set in Claude Code, by its own order. "default" is the one of the account.
export function usualModel(
  folder: string,
  homeFolder: string,
  environment: Readonly<Record<string, string>>,
): string {
  const settings = environment["CLAUDE_CONFIG_DIR"] ?? join(homeFolder, ".claude");
  const files = [
    join(folder, ".claude", "settings.local.json"),
    join(folder, ".claude", "settings.json"),
    join(settings, "settings.json"),
  ];
  const own = files.map((file) => {
    try {
      return (JSON.parse(readFileSync(file, "utf8")) as { model?: unknown } | null)?.model;
    } catch {
      return undefined;
    }
  });
  return (
    [environment["ANTHROPIC_MODEL"], ...own].find(
      (model): model is string => typeof model === "string" && model !== "",
    ) ?? "default"
  );
}

// "haiku" is the name of a family, so it always means the newest one. A conversation remembers its model,
// and not how hard it thinks. Nothing here changes the person's settings.
export function levelOptions(
  turn: TurnLevel | undefined,
  usual: () => string,
): Pick<Options, "model" | "effort"> {
  if (turn === undefined) return {};
  if (turn.level === "basic") return { model: "haiku" };
  return {
    ...(turn.changed ? { model: usual() } : {}),
    ...(turn.level === "maximum" ? { effort: "xhigh" as const } : {}),
  };
}
