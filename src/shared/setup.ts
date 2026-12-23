import { z } from "zod";
import { EngineName } from "./engine-setup.ts";
import { defineEvent } from "./events.ts";

// The first-run setup: five parts, one after another. The server keeps the progress, so another
// device goes on with it. Only the AI is required.
// The safe place comes before the first agent, because it decides where new agents live.
export const setupParts = ["ai", "backups", "agent", "phone", "computer"] as const;
export const SetupPart = z.enum(setupParts);
export type SetupPart = z.infer<typeof SetupPart>;

const PartState = z.enum(["todo", "done", "skipped"]);
export type PartState = z.infer<typeof PartState>;

// The first agent that the person got in the setup. `purpose` is what they wrote when they made it.
export const SetupAgent = z.object({
  id: z.string(),
  how: z.enum(["created", "added", "restored"]),
  purpose: z.string().max(2000),
});
export type SetupAgent = z.infer<typeof SetupAgent>;

export const SetupState = z.object({
  // Until then, the first page opens the setup by itself.
  finished: z.boolean(),
  // Grows with each saved change, so a page can tell an old answer from a new one.
  revision: z.number().int().nonnegative(),
  // The person has seen the first words, or began before there were any. They show once per new setup.
  welcomed: z.boolean().default(true),
  // What the person sees now. "ready" is the last screen.
  part: z.enum([...setupParts, "ready"]),
  parts: z.object({
    ai: PartState,
    agent: PartState,
    phone: PartState,
    backups: PartState,
    computer: PartState,
  }),
  // The AI that the person picked and sets up now.
  engine: EngineName.nullable(),
  agent: SetupAgent.nullable(),
});
export type SetupState = z.infer<typeof SetupState>;

export const freshSetup: SetupState = {
  finished: false,
  revision: 0,
  welcomed: false,
  part: "ai",
  parts: { ai: "todo", agent: "todo", phone: "todo", backups: "todo", computer: "todo" },
  engine: null,
  agent: null,
};

export const SetupChange = z.discriminatedUnion("do", [
  // Leave the first words, and begin.
  z.object({ do: z.literal("begin") }),
  // Go to one part from the map.
  z.object({ do: z.literal("open"), part: SetupPart }),
  // The part is done, or left for later: go on with the next one.
  z.object({ do: z.literal("settle"), part: SetupPart, as: z.enum(["done", "skipped"]) }),
  z.object({ do: z.literal("engine"), engine: EngineName.nullable() }),
  z.object({ do: z.literal("agent"), agent: SetupAgent.nullable() }),
  z.object({ do: z.literal("finish") }),
  // Run it again from settings.
  z.object({ do: z.literal("again") }),
]);
export type SetupChange = z.infer<typeof SetupChange>;

// The next part that waits, after this one first. With none left, the last screen.
function nextPart(parts: SetupState["parts"], after: SetupPart): SetupState["part"] {
  const start = setupParts.indexOf(after) + 1;
  const order = [...setupParts.slice(start), ...setupParts.slice(0, start)];
  return order.find((part) => parts[part] === "todo") ?? "ready";
}

// The setup of another person of this Agent Hub. The computer is ready, and maybe the AI too.
export function setupForProfile(aiReady: boolean, finished: boolean): SetupState {
  const parts: SetupState["parts"] = { ...freshSetup.parts, computer: "done", ai: aiReady ? "done" : "todo" };
  return { ...freshSetup, finished, parts, part: aiReady ? nextPart(parts, "ai") : "ai" };
}

// Every change means that the person has begun, so the first words do not come back.
export function changeSetup(state: SetupState, change: SetupChange): SetupState {
  return { ...applied(state, change), welcomed: true };
}

function applied(state: SetupState, change: SetupChange): SetupState {
  switch (change.do) {
    case "begin":
      return state;
    case "open":
      return { ...state, part: change.part };
    case "settle": {
      // The AI is the one part that cannot be left out.
      if (change.part === "ai" && change.as === "skipped") return state;
      const parts = { ...state.parts, [change.part]: change.as };
      return {
        ...state,
        parts,
        part: nextPart(parts, change.part),
        // The steps of the AI are over.
        engine: change.part === "ai" ? null : state.engine,
      };
    }
    case "engine":
      return { ...state, engine: change.engine };
    case "agent":
      return { ...state, agent: change.agent };
    case "finish":
      return state.parts.ai === "done" ? { ...state, finished: true } : state;
    case "again":
      return { ...freshSetup, finished: state.finished };
  }
}

export const setupChanged = defineEvent("setup.changed", SetupState);
