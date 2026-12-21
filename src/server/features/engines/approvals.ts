import { z } from "zod";
import { actionKinds, type ActionKind } from "../../../shared/engine-events.ts";
import type { ApprovalAnswer, ApprovalRequest } from "../../../shared/engine-port.ts";
import { decideApproval, type PermissionAgent } from "../../engine/permissions.ts";
import type { JsonStore } from "../../state/store.ts";

// The core's answer to an adapter's `requestApproval`: it answers by itself for full trust or a
// remembered "Do not ask again", and asks the person otherwise. Remembered kinds are kept per agent.

export const Remembered = z.record(z.string(), z.array(z.enum(actionKinds)));
export type Remembered = z.infer<typeof Remembered>;

export interface GateAgent extends PermissionAgent {
  readonly id: string;
}

// The person's answer. `remember`: "Do not ask again" for this kind of action, for this agent.
export interface PersonAnswer {
  readonly answer: ApprovalAnswer;
  readonly remember: boolean;
}

export interface ApprovalGate {
  // Answers one request of an engine. `ask` shows the question to the person and waits.
  readonly answer: (
    agent: GateAgent,
    request: ApprovalRequest,
    ask: (request: ApprovalRequest) => Promise<PersonAnswer>,
  ) => Promise<ApprovalAnswer>;
  readonly remembered: (agentId: string) => Promise<ActionKind[]>;
  // Forgets every "Do not ask again" of one agent.
  readonly forget: (agentId: string) => Promise<void>;
}

export function createApprovalGate(store: JsonStore<Remembered>): ApprovalGate {
  const remembered = async (agentId: string): Promise<ActionKind[]> => (await store.read())[agentId] ?? [];
  return {
    remembered,
    answer: async (agent, request, ask) => {
      if (decideApproval(agent, await remembered(agent.id), request.actionKind) === "allow") return "allow";
      const reply = await ask(request);
      // Only an allowed action is remembered: "Do not ask again" never blocks the agent for good.
      if (reply.remember && reply.answer === "allow") {
        await store.update((current) => {
          const kinds = new Set(current[agent.id] ?? []);
          kinds.add(request.actionKind);
          return { ...current, [agent.id]: [...kinds].sort() };
        });
      }
      return reply.answer;
    },
    forget: async (agentId) => {
      await store.update((current) => {
        const { [agentId]: _gone, ...rest } = current;
        return rest;
      });
    },
  };
}
