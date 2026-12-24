import { z } from "zod";

// How much intelligence the person wants for a message. "basic" is faster and uses less of the plan,
// "maximum" is slower and uses much more. "normal" is what the program of the AI does by itself.
export const levels = ["basic", "normal", "maximum"] as const;
export const Level = z.enum(levels);
export type Level = z.infer<typeof Level>;

// What an engine gets for one turn.
export interface TurnLevel {
  readonly level: Level;
  // The conversation may still have another level. The programs remember that one, so an engine
  // must then also set again what this level leaves alone.
  readonly changed: boolean;
}

interface Leveled {
  readonly level?: Level | undefined;
}

// The messages of one turn share a level: that of the last one.
export const levelOf = (messages: readonly Leveled[]): Level => messages.at(-1)?.level ?? "normal";

// `before`: the turns that the conversation already had, the last one at the end.
export function turnLevel(
  messages: readonly Leveled[],
  before: readonly { readonly state: string; readonly messages: readonly Leveled[] }[],
): TurnLevel {
  const level = levelOf(messages);
  // A turn that did not end well may have stopped before its level was set, so the ones before it count too.
  const sure = before.findLastIndex((turn) => turn.state === "done");
  return { level, changed: before.slice(Math.max(sure, 0)).some((turn) => levelOf(turn.messages) !== level) };
}
