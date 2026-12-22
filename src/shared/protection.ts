// What keeps an agent safe, by where its folder is and where its copies go.
import { z } from "zod";

// The folder that Agent Hub makes in a backup place. No agent lives in it.
export const backupFolderName = "Agent Hub Backup";

export const inBackupFolder = (path: string): boolean =>
  path.split(/[\\/]/).some((part) => part.toLowerCase() === backupFolderName.toLowerCase());

// The program that keeps a folder online. "other": the person said that some program does.
export const SyncProgram = z.enum(["google-drive", "onedrive", "dropbox", "other"]);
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
