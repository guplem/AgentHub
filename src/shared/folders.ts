import { z } from "zod";

// A place to start from in the folder picker: the person's home, Documents, Desktop, Downloads, or a drive.
export const FolderPlace = z.object({
  kind: z.enum(["home", "documents", "desktop", "downloads", "drive"]),
  path: z.string(),
  // The name of a drive, such as "D:". Empty for the others: the page words them.
  name: z.string(),
});
export type FolderPlace = z.infer<typeof FolderPlace>;

export const FolderItem = z.object({ name: z.string(), path: z.string() });
export type FolderItem = z.infer<typeof FolderItem>;

// One folder of the computer and the folders inside it. Files are not listed: the picker picks folders.
export const FolderListing = z.object({
  path: z.string(),
  name: z.string(),
  // Null at the top of a drive.
  parent: z.string().nullable(),
  folders: z.array(FolderItem),
  places: z.array(FolderPlace),
});
export type FolderListing = z.infer<typeof FolderListing>;

export const CreateFolderBody = z.object({
  parent: z.string().min(1),
  name: z.string().trim().min(1).max(120),
});
export type CreateFolderBody = z.infer<typeof CreateFolderBody>;

// The reason in an error answer of the folders API. The page shows a text for each one.
export const folderErrors = [
  "folder-missing",
  "cannot-read",
  // The person told their Mac not to let Agent Hub in.
  "not-allowed",
  "already-exists",
  "bad-name",
  "cannot-write",
] as const;
export type FolderError = (typeof folderErrors)[number];
