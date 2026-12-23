// What keeps an agent safe, by where its folder is and where its copies go.
import { z } from "zod";
import { AgentColor } from "./agent-colors.ts";
import { Agent, AgentIcon } from "./agents.ts";

// The folder that Agent Hub makes in a backup place. No agent lives in it.
export const backupFolderName = "Agent Hub Backup";

export const inBackupFolder = (path: string): boolean =>
  path.split(/[\\/]/).some((part) => part.toLowerCase() === backupFolderName.toLowerCase());

// The program that keeps a folder online. "other": the person said that some program does.
export const SyncProgram = z.enum(["google-drive", "onedrive", "dropbox", "icloud", "other"]);
export type SyncProgram = z.infer<typeof SyncProgram>;

// "online": a program keeps the agent's folder online. "copied": a copy goes to another disk or to
// the internet. "own-copy": the folder is a git repository with its own copy elsewhere. "same-disk":
// there is a copy, but the disk that holds the agent holds it too. "none": there is only the folder.
export const Protection = z.object({
  by: z.enum(["online", "copied", "own-copy", "same-disk", "none"]),
  // For "online".
  program: SyncProgram.nullable(),
  // True when the chats with the agent are only on this computer.
  chatsHere: z.boolean(),
});
export type Protection = z.infer<typeof Protection>;

// What a folder would mean for an agent in it, before the person adds it.
export const FolderAbout = z.object({
  protection: Protection,
  // Where its copies would go.
  copies: z.array(z.object({ kind: z.enum(["folder", "github"]), path: z.string() })),
  // The general switch of the backups.
  enabled: z.boolean(),
});
export type FolderAbout = z.infer<typeof FolderAbout>;

// The folders that a program keeps online on this computer, for the person to choose from.
export const CloudChoices = z.array(z.object({ program: SyncProgram, path: z.string() }));
export type CloudChoices = z.infer<typeof CloudChoices>;

// An agent that lives in a folder and is not in the list yet, such as one of another computer.
export const LivingAgent = z.object({
  folder: z.string(),
  name: z.string(),
  color: AgentColor,
  icon: AgentIcon,
});
export type LivingAgent = z.infer<typeof LivingAgent>;

// What a folder is, before the person keeps agents or copies there.
export const FolderLook = z.object({
  path: z.string(),
  online: SyncProgram.nullable(),
  // True when only the person can tell whether a program keeps it online.
  ask: z.boolean(),
  // True when it is on the main disk of the computer, or nobody can tell.
  sameDisk: z.boolean(),
  // Where new agents would go.
  home: z.string(),
  living: z.array(LivingAgent),
  // How many more agents have a copy in the backup there.
  copies: z.number().int(),
});
export type FolderLook = z.infer<typeof FolderLook>;

// `online` is the answer of the person, when the page asked.
export const HomeBody = z.object({ path: z.string().min(1), online: z.boolean().optional() });
export type HomeBody = z.infer<typeof HomeBody>;

export const FolderBody = z.object({ path: z.string().min(1) });
export type FolderBody = z.infer<typeof FolderBody>;

export const UseBody = z.object({ path: z.string().min(1), folders: z.array(z.string().min(1)).min(1) });
export type UseBody = z.infer<typeof UseBody>;

export const UsedAgents = z.object({
  agents: z.array(Agent),
  // True when some chats cannot be read yet. They come by themselves.
  chatsOnTheWay: z.boolean(),
});
export type UsedAgents = z.infer<typeof UsedAgents>;

// Where the new agents go now.
export const AgentsHome = z.object({
  path: z.string(),
  // What would protect a new agent there.
  protection: Protection,
  online: SyncProgram.nullable(),
  sameDisk: z.boolean(),
});
export type AgentsHome = z.infer<typeof AgentsHome>;
