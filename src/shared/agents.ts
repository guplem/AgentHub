import { z } from "zod";
import { AgentColor } from "./agent-colors.ts";
import { defineEvent } from "./events.ts";
import { engineNames } from "./engine-port.ts";

// The icons an agent may wear. The page draws each one with the icon of the same name.
export const agentIcons = [
  "bot",
  "book",
  "graduation-cap",
  "dumbbell",
  "chef-hat",
  "gem",
  "receipt",
  "calendar",
  "sparkles",
  "palette",
] as const;
export const AgentIcon = z.enum(agentIcons);
export type AgentIcon = z.infer<typeof AgentIcon>;

// "ask": the agent asks before it acts outside its folder. "full": it never asks.
export const TrustLevel = z.enum(["ask", "full"]);
export type TrustLevel = z.infer<typeof TrustLevel>;

export const EngineName = z.enum(engineNames);
export type EngineName = z.infer<typeof EngineName>;

// One agent that Agent Hub knows. The folder is the agent; this is only what Agent Hub keeps about it.
export const Agent = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  // The absolute path of the agent's folder on the computer.
  folder: z.string().min(1),
  color: AgentColor,
  icon: AgentIcon,
  // Null until the person picks the AI that runs the agent.
  engine: EngineName.nullable(),
  trust: TrustLevel,
  // Whether the backups copy this agent.
  backup: z.boolean(),
  createdAt: z.string(),
  // The message that waits in the first chat, for an agent made from a template.
  firstMessage: z.string().optional(),
});
export type Agent = z.infer<typeof Agent>;

// The id of the chats with the AI and no agent (`server/features/agents/direct.ts`). No agent has it.
export const directId = "direct";

// Something the person may want to know about an agent's folder. None of them stops the agent.
// "missing-folder": the folder is gone or cannot be read. "no-instructions": neither AGENTS.md nor CLAUDE.md.
export const AgentWarning = z.enum(["missing-folder", "no-instructions"]);
export type AgentWarning = z.infer<typeof AgentWarning>;

export const AgentEntry = z.object({ agent: Agent, warnings: z.array(AgentWarning) });
export type AgentEntry = z.infer<typeof AgentEntry>;

// Where a skill lives: `skills/` (the standard place), `.agents/skills/`, `.claude/skills/`, or a
// command in `.claude/commands/`.
export const SkillPlace = z.enum(["skills", "agents", "claude", "commands"]);
export type SkillPlace = z.infer<typeof SkillPlace>;

export const Skill = z.object({
  name: z.string(),
  description: z.string(),
  // The path of its file inside the agent's folder, with forward slashes.
  path: z.string(),
  place: SkillPlace,
});
export type Skill = z.infer<typeof Skill>;

// What Agent Hub found in an agent's folder.
// The names that a folder may have in an agent, the standard one first. `data` is the older layout;
// the others are those of the Spanish and Catalan guides.
export const memoryFolders = ["memory", "data", "memoria", "datos", "dades"] as const;
export const resultFolders = ["exports", "exportaciones", "exportacions"] as const;

export const AgentLayout = z.object({
  // "agents": AGENTS.md. "claude": only CLAUDE.md. Null: neither.
  instructions: z.enum(["agents", "claude"]).nullable(),
  memory: z.enum(memoryFolders).nullable(),
  // The folder of the results.
  exports: z.enum(resultFolders).nullable(),
  // An `index.html` at the top: the agent's own panel.
  panel: z.boolean(),
  skills: z.array(Skill),
  warnings: z.array(AgentWarning),
});
export type AgentLayout = z.infer<typeof AgentLayout>;

export const AgentDetail = z.object({ agent: Agent, layout: AgentLayout });
export type AgentDetail = z.infer<typeof AgentDetail>;

export const AgentList = z.array(AgentEntry);

// A name on one line, with single spaces, 1 to 80 characters.
const AgentName = z
  .string()
  .transform((name) => name.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1).max(80));

export const AddAgentBody = z.object({
  folder: z.string().min(1),
  // The name to show. Defaults to the folder's name.
  name: AgentName.optional(),
  color: AgentColor.optional(),
});
export type AddAgentBody = z.infer<typeof AddAgentBody>;

export const agentLanguages = ["en", "es", "ca"] as const;

export const CreateAgentBody = z.object({
  name: AgentName,
  // What the agent should help with, in the person's words.
  purpose: z.string().trim().max(2000),
  color: AgentColor,
  icon: AgentIcon.optional(),
  // The folder that will hold the agent's new folder, such as Documents/Agents.
  parent: z.string().min(1),
  // The language of the texts written in the new files.
  language: z.enum(agentLanguages),
  // The id of a ready-made agent to start from. Its files then replace the ones made from `purpose`.
  template: z.string().optional(),
});
export type CreateAgentBody = z.infer<typeof CreateAgentBody>;

// A ready-made agent that the person can start from.
export const AgentTemplateView = z.object({
  id: z.string(),
  icon: AgentIcon,
  color: AgentColor,
  // What the person reads before they choose it.
  card: z.record(z.enum(agentLanguages), z.object({ name: z.string(), text: z.string() })),
  // The person already has an agent like it, so nobody suggests it.
  have: z.boolean(),
});
export type AgentTemplateView = z.infer<typeof AgentTemplateView>;

export const UpdateAgentBody = z.object({
  name: AgentName.optional(),
  color: AgentColor.optional(),
  icon: AgentIcon.optional(),
  engine: EngineName.nullable().optional(),
  trust: TrustLevel.optional(),
  backup: z.boolean().optional(),
});
export type UpdateAgentBody = z.infer<typeof UpdateAgentBody>;

export const AgentDefaults = z.object({
  // Where a new agent goes unless the person picks another place.
  parent: z.string(),
});
export type AgentDefaults = z.infer<typeof AgentDefaults>;

// The reason in an error answer of the agents API. The page shows a text for each one.
// "already-added": that folder is in the list. "name-taken": a new agent's folder name is in use.
// "inside-backup": the folder is a copy in a backup, which Agent Hub replaces and never copies.
// "too-broad": the folder is the person's home or the top of a drive, which cannot be one agent.
export const agentErrors = [
  "not-found",
  "folder-missing",
  "not-a-folder",
  "already-added",
  "name-taken",
  "too-broad",
  "cannot-write",
  // The person told their Mac not to let Agent Hub in.
  "not-allowed",
  "inside-backup",
] as const;
export type AgentError = (typeof agentErrors)[number];

// The list changed: an agent was added, created, changed or removed.
export const agentsChanged = defineEvent("agents.changed", z.object({ agents: AgentList }));
