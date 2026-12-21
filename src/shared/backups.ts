import { z } from "zod";
import { AgentColor } from "./agent-colors.ts";
import { AgentIcon } from "./agents.ts";
import { defineEvent } from "./events.ts";

// Why a backup place takes no copies now.
// "offline": the disk or the folder is not there. "full": no room is left. "cannot-write": the
// computer refuses to write there. "changed": the folder is there, but the earlier copies are gone,
// such as another disk with the same letter.
export const PlaceProblem = z.enum(["offline", "full", "cannot-write", "changed"]);
export type PlaceProblem = z.infer<typeof PlaceProblem>;

// Why one agent has no new copy. "missing": its folder is gone. "empty": its folder holds nothing,
// while the copy does. "inside-place": its folder and the backup hold one another.
export const AgentCopyProblem = z.enum(["missing", "empty", "inside-place"]);
export type AgentCopyProblem = z.infer<typeof AgentCopyProblem>;

// Why one file was left for later, or cannot be copied. "busy": another program holds it. "name":
// the place does not accept its name. "too-big": the place does not accept its size.
export const SkippedFile = z.object({
  // The path inside the agent's folder, with forward slashes.
  path: z.string(),
  reason: z.enum(["busy", "name", "too-big"]),
});
export type SkippedFile = z.infer<typeof SkippedFile>;

export const BackupPlace = z.object({
  id: z.string(),
  kind: z.enum(["folder"]),
  // The folder that the person picked.
  path: z.string(),
  problem: PlaceProblem.nullable(),
  // The copy that runs now, or null.
  copying: z.object({ agent: z.string(), done: z.number().int(), total: z.number().int() }).nullable(),
  // True while some agent waits for its copy here.
  waiting: z.boolean(),
  // When this place last had a full and current copy of an agent.
  lastCopyAt: z.string().nullable(),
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
  problem: AgentCopyProblem.nullable(),
  // The first few files that have no current copy.
  skipped: z.array(SkippedFile),
});
export type BackupAgent = z.infer<typeof BackupAgent>;

// The state at a glance. "off": the general switch is off. "no-place": no place yet. "nothing": no
// agent to copy. "copying": a copy runs or waits. "offline": a place is away for a short time, which
// is normal for a disk. "problem": the person must do something. "safe": every copy is current.
export const BackupState = z.enum(["off", "no-place", "nothing", "copying", "offline", "problem", "safe"]);
export type BackupState = z.infer<typeof BackupState>;

export const BackupsView = z.object({
  enabled: z.boolean(),
  historyDays: z.number().int(),
  state: BackupState,
  lastCopyAt: z.string().nullable(),
  places: z.array(BackupPlace),
  agents: z.array(BackupAgent),
});
export type BackupsView = z.infer<typeof BackupsView>;

export const historyDayChoices = [7, 14, 30, 90] as const;

export const BackupsChange = z.object({
  enabled: z.boolean().optional(),
  historyDays: z.number().int().min(1).max(365).optional(),
});
export type BackupsChange = z.infer<typeof BackupsChange>;

export const AddPlaceBody = z.object({ path: z.string().min(1) });
export type AddPlaceBody = z.infer<typeof AddPlaceBody>;

// The reason in an error answer of the backups API. The page shows a text for each one.
// "holds-agent": an agent lives inside that folder. "inside-agent": the folder is inside an agent.
export const backupErrors = [
  "not-found",
  "folder-missing",
  "already-added",
  "holds-agent",
  "inside-agent",
  "cannot-write",
] as const;
export type BackupError = (typeof backupErrors)[number];

export const backupsChanged = defineEvent("backups.changed", BackupsView);
