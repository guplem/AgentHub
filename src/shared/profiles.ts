import { z } from "zod";
import { AgentColor } from "./agent-colors.ts";
import { defineEvent } from "./events.ts";

// A profile is one person's Agent Hub: their agents, chats, backups and devices, at an address of its
// own. The AI, Tailscale, the updates and the settings of the computer are the same for every profile.
export const mainProfile = "main";
export const maxProfiles = 10;
export const minPassword = 4;

// The answer code of a request to a profile whose password nobody typed yet.
export const profileLockedCode = "profile_locked";

export const ProfileName = z.string().trim().min(1).max(30);
export const ProfilePassword = z.string().min(minPassword).max(200);

export const Profile = z.object({
  id: z.string(),
  // Null for the first profile while nobody named it.
  name: z.string().nullable(),
  color: AgentColor,
  port: z.number(),
  hasPassword: z.boolean(),
  // False while it does not run, such as when another program uses its address.
  open: z.boolean(),
});
export type Profile = z.infer<typeof Profile>;

export const ProfilesView = z.object({
  current: Profile,
  // Null on another device, which only knows its own profile.
  others: z.array(Profile).nullable(),
  several: z.boolean(),
});
export type ProfilesView = z.infer<typeof ProfilesView>;

// What the page asks before anything else, also while the profile is locked.
export const ProfileAccess = z.object({
  // The page runs on the computer itself.
  local: z.boolean(),
  locked: z.boolean(),
  view: ProfilesView,
});
export type ProfileAccess = z.infer<typeof ProfileAccess>;

export const CreateProfileBody = z.object({
  name: ProfileName,
  // The name of the person who creates it, while their own profile has none.
  mine: ProfileName.optional(),
  // A password for their own profile.
  password: ProfilePassword.optional(),
});
export type CreateProfileBody = z.infer<typeof CreateProfileBody>;

export const RenameProfileBody = z.object({ name: ProfileName });
export const PasswordBody = z.object({ password: ProfilePassword.nullable() });
export const UnlockBody = z.object({ password: z.string().max(200) });

export const ProfileProblem = z.enum([
  "name-taken",
  "own-name-missing",
  "too-many",
  "no-address",
  "wrong-password",
  "wait",
  "only-on-computer",
  "main-stays",
  "not-found",
]);
export type ProfileProblem = z.infer<typeof ProfileProblem>;

export const profilesChanged = defineEvent("profiles.changed", z.object({}));
