import { z } from "zod";

// The colour names of an agent. Each one has `--agent-<name>-bg` and `--agent-<name>-ink` tokens.
export const agentColors = ["blue", "green", "orange", "pink", "purple", "teal", "yellow", "red"] as const;
export type AgentColor = (typeof agentColors)[number];
export const AgentColor = z.enum(agentColors);
