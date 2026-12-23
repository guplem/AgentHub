import { z } from "zod";
import { AgentColor } from "./agent-colors.ts";
import { AgentIcon, agentLanguages } from "./agents.ts";
import { defineEvent } from "./events.ts";
import { AgentsHome, Protection, SyncProgram } from "./protection.ts";

// Why a backup place takes no copies now.
// "offline": the disk or the folder is not there. "full": no room is left. "cannot-write": the
// computer refuses to write there. "changed": the folder is there, but the earlier copies are gone,
// such as another disk with the same letter. Only for GitHub: "signed-out": the login ended.
// "public": everybody can see the repository, so no agent goes there. "slow": GitHub asks to wait.
export const PlaceProblem = z.enum([
  "offline",
  "full",
  "cannot-write",
  "changed",
  "signed-out",
  "public",
  "slow",
]);
export type PlaceProblem = z.infer<typeof PlaceProblem>;

// Why one agent has no new copy. "missing": its folder is gone. "empty": its folder holds nothing,
// while the copy does. "inside-place": its folder and the backup hold one another. "half-restored": a
// restore over it broke off and could not be undone, so its good copy stays as it is. "own-copy": the
// agent keeps its own copy on GitHub or a similar place, so Agent Hub leaves that to it. This last one
// is no problem for the person.
export const AgentCopyProblem = z.enum([
  "missing",
  "not-allowed",
  "empty",
  "inside-place",
  "half-restored",
  "own-copy",
]);
export type AgentCopyProblem = z.infer<typeof AgentCopyProblem>;

// Why one file was left for later, or cannot be copied. "busy": another program holds it. "name":
// the place does not accept its name. "too-big": the place does not accept its size. "secret": it
// holds a password, so it does not go to GitHub.
export const SkippedFile = z.object({
  // The path inside the agent's folder, with forward slashes.
  path: z.string(),
  reason: z.enum(["busy", "name", "too-big", "secret"]),
});
export type SkippedFile = z.infer<typeof SkippedFile>;

export const BackupPlace = z.object({
  id: z.string(),
  // "computer": the daily copies of the agents that a program keeps online, in Agent Hub's own data.
  kind: z.enum(["folder", "github", "computer"]),
  // The folder that the person picked. For GitHub, the owner and the name of the repository.
  path: z.string(),
  // The page of the repository on GitHub.
  link: z.string().nullable(),
  problem: PlaceProblem.nullable(),
  // The copy that runs now, or null.
  copying: z.object({ agent: z.string(), done: z.number().int(), total: z.number().int() }).nullable(),
  // True while some agent waits for its copy here.
  waiting: z.boolean(),
  // It works now, or looks whether it can. An old problem stays until that ends.
  trying: z.boolean(),
  // When this place last had a full and current copy of an agent.
  lastCopyAt: z.string().nullable(),
  // When this place last had the chats of an agent whose files are in the same cloud.
  lastChatsAt: z.string().nullable(),
  // The program that keeps the folder online.
  online: SyncProgram.nullable(),
  // True when every agent here lives in the same cloud, so this place keeps only their chats.
  home: z.boolean(),
  // The person must do something about its problem. A disk that is away for a day needs nothing.
  needsPerson: z.boolean(),
  // Every agent that is copied has a current copy here, away from its own disk.
  complete: z.boolean(),
});
export type BackupPlace = z.infer<typeof BackupPlace>;

export const BackupAgent = z.object({
  id: z.string(),
  name: z.string(),
  color: AgentColor,
  icon: AgentIcon,
  // The switch of this agent.
  backup: z.boolean(),
  // The newest copy among the places.
  lastCopyAt: z.string().nullable(),
  problem: AgentCopyProblem.exclude(["own-copy"]).nullable(),
  // The agent keeps its own copy on GitHub or a similar place.
  ownCopy: z.boolean(),
  protection: Protection,
  // The first few files that have no current copy.
  skipped: z.array(SkippedFile),
});
export type BackupAgent = z.infer<typeof BackupAgent>;

// The state at a glance. "off": the general switch is off. "no-place": no place yet. "nothing": no
// agent to copy. "part": some agents have no backup, and others do. "same-disk": the only copy of an
// agent is on the disk of the agent itself. "copying": a copy runs or waits. "offline": a place is away for a short time, which
// is normal for a disk. "problem": the person must do something. "safe": every copy is current.
export const BackupState = z.enum([
  "off",
  "no-place",
  "nothing",
  "part",
  "same-disk",
  "copying",
  "offline",
  "problem",
  "safe",
]);
export type BackupState = z.infer<typeof BackupState>;

export const BackupsView = z.object({
  enabled: z.boolean(),
  historyDays: z.number().int(),
  state: BackupState,
  lastCopyAt: z.string().nullable(),
  places: z.array(BackupPlace),
  agents: z.array(BackupAgent),
  // Where new agents go.
  home: AgentsHome,
});
export type BackupsView = z.infer<typeof BackupsView>;

export const historyDayChoices = [7, 14, 30, 90] as const;

export const BackupsChange = z.object({
  enabled: z.boolean().optional(),
  historyDays: z.number().int().min(1).max(365).optional(),
});
export type BackupsChange = z.infer<typeof BackupsChange>;

// `online`: the person said whether a program keeps the folder online.
// `onlyCopies`: no agent lives there, so a home for new agents in it goes back to the usual folder.
export const AddPlaceBody = z.object({
  path: z.string().min(1),
  online: z.boolean().optional(),
  onlyCopies: z.boolean().optional(),
});
export type AddPlaceBody = z.infer<typeof AddPlaceBody>;

// The reason in an error answer of the backups API. The page shows a text for each one.
// "holds-agent": an agent lives inside the backup of that folder. "inside-agent": the folder is inside an agent.
// "inside-backup": the folder is a part of a backup, or of Agent Hub's own data.
export const backupErrors = [
  "not-found",
  "folder-missing",
  "already-added",
  "holds-agent",
  "inside-agent",
  "cannot-write",
  "inside-backup",
  // A restore runs already.
  "busy",
  // An agent works in a chat now, so its files may change.
  "working",
] as const;
export type BackupError = (typeof backupErrors)[number];

export const backupsChanged = defineEvent("backups.changed", BackupsView);

// The chats of an agent in its copy, beside its files. The page names one of them "a chat".
export const chatsFolder = ".agent-hub-chats";

// Bringing an agent back.

// Where the copies are. The path is the folder that the person picked, or the backup folder itself.
export const RestoreSource = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("folder"), path: z.string().min(1) }),
  // The repository that Agent Hub is connected to.
  z.object({ kind: z.literal("github") }),
]);
export type RestoreSource = z.infer<typeof RestoreSource>;

// One agent found in a backup.
export const FoundAgent = z.object({
  // Names the copy in its backup.
  key: z.string(),
  // The id that the agent had when it was copied. Null when the backup does not say.
  agentId: z.string().nullable(),
  name: z.string(),
  color: AgentColor,
  icon: AgentIcon,
  // When the live copy last changed. Null when there is no whole live copy.
  copiedAt: z.string().nullable(),
  // The days with a daily copy, newest first, such as "2026-12-21".
  days: z.array(z.string()),
  // The day of `days` whose copy holds the same as the newest one. Null when each day differs from it.
  sameAsNewest: z.string().nullable(),
});
export type FoundAgent = z.infer<typeof FoundAgent>;

export const FoundBackup = z.object({ agents: z.array(FoundAgent) });
export type FoundBackup = z.infer<typeof FoundBackup>;

export const RestoreBody = z.object({
  source: RestoreSource,
  key: z.string().min(1),
  // A day of `days`, or null for the live copy.
  day: z
    .string()
    .regex(/^\d{4}-\d\d-\d\d$/)
    .nullable(),
  to: z.discriminatedUnion("kind", [
    // A new agent, in a new folder inside `parent`.
    z.object({ kind: z.literal("new"), parent: z.string().min(1) }),
    // In place of what an agent holds now. A safety copy of that is made first.
    z.object({ kind: z.literal("over"), agentId: z.string().min(1) }),
  ]),
  // The language of the page, for the name of the safety copy's folder.
  language: z.enum(agentLanguages).default("en"),
});
export type RestoreBody = z.infer<typeof RestoreBody>;

// Why a restore failed. "full" and "cannot-write" are about the computer. "source-gone": the backup
// went away. "damaged": the copy cannot be read whole. "bad-parent": the new agent would live inside
// a backup. "interrupted": the computer went off in the middle.
export const RestoreProblem = z.enum([
  "full",
  "cannot-write",
  "source-gone",
  "damaged",
  "bad-parent",
  "interrupted",
  "no-internet",
  "signed-out",
]);
export type RestoreProblem = z.infer<typeof RestoreProblem>;

export const RestoreStatus = z.object({
  state: z.enum(["idle", "running", "done", "failed"]),
  // The agent's name.
  name: z.string(),
  done: z.number().int(),
  total: z.number().int(),
  // The agent that holds the restored files. Null until it is done.
  agentId: z.string().nullable(),
  // The folder with what was there before. Null when there was nothing.
  safetyCopy: z.string().nullable(),
  // True while the person can still stop it, because nothing of the agent changed.
  canCancel: z.boolean(),
  // True when the agent now holds a mix of old and restored files.
  halfDone: z.boolean(),
  // True when the backup never holds some kinds of files, such as passwords, so a new agent misses them.
  leftOut: z.boolean(),
  // Files that could not be brought back.
  skipped: z.array(z.string()),
  problem: RestoreProblem.nullable(),
});
export type RestoreStatus = z.infer<typeof RestoreStatus>;

export const restoreChanged = defineEvent("backups.restore", RestoreStatus);

// The way to GitHub. "not-ready": this version has no way to sign in. "idle": no login runs; the
// places tell whether GitHub is connected. "code": the person types `code` at `link`. "finishing":
// the repository is being made.
export const GitHubStatus = z.object({
  state: z.enum(["not-ready", "idle", "starting", "code", "finishing", "failed"]),
  code: z.string().nullable(),
  link: z.string().nullable(),
  problem: z.enum(["offline", "refused", "expired", "failed"]).nullable(),
});
export type GitHubStatus = z.infer<typeof GitHubStatus>;

export const githubChanged = defineEvent("backups.github", GitHubStatus);
