import { z } from "zod";

// What the settings page shows about updates.
export const UpdatesStatus = z.object({
  current: z.string(),
  // Null when updates work here; else why not: a copy run from the source, or no release key yet.
  unavailable: z.enum(["development", "no_key"]).nullable(),
  auto: z.boolean(),
  phase: z.enum(["idle", "checking", "installing", "waiting", "restarting", "restart_needed"]).catch("idle"),
  // The newest version found, or null before the first check.
  latest: z.string().nullable(),
  // A newer version was found and is not installed, such as with automatic updates off.
  available: z.boolean(),
  lastCheckAt: z.string().nullable(),
  // When the checks or installs started to fail, or null. A short network loss is normal, so the
  // page shows a problem only after a day.
  failingSince: z.string().nullable(),
  // What failed last: looking for a version, or installing it. Null when nothing fails.
  failedAt: z.enum(["check", "install"]).nullable(),
});
export type UpdatesStatus = z.infer<typeof UpdatesStatus>;

export const UpdatesSettings = z.object({
  // Installs each new release by itself, breaking ones included. On by default.
  auto: z.boolean().default(true),
});
export type UpdatesSettings = z.infer<typeof UpdatesSettings>;

// "Check for updates". `install: false` only looks, and the person then decides.
export const UpdatesCheck = z.object({ install: z.boolean().optional() });

export const UpdatesSettingsChange = z.object({ auto: z.boolean().optional() });
