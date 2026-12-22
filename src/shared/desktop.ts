import { z } from "zod";

// What the running server tells `agenthub status` and the tray icon.
export const DesktopStatus = z.object({
  app: z.literal("agenthub"),
  version: z.string(),
  port: z.number().int(),
  // "working" while an agent works, "needs_you" while one waits for the person.
  activity: z.enum(["idle", "working", "needs_you"]).catch("working"),
  // True when a supervisor starts the server again after a restart request.
  supervised: z.boolean(),
  // The process of the server, for the tray and the tests.
  pid: z.number().int(),
  // When this server started, so a restart can tell the new server from the old one.
  startedAt: z.string(),
});
export type DesktopStatus = z.infer<typeof DesktopStatus>;

// The settings of Agent Hub as a program on this computer.
// Each field has a default, so a file from an older Agent Hub still reads when a field is added.
export const DesktopSettings = z.object({
  // Keeps the computer from sleeping while Agent Hub runs. Off by default.
  keepAwake: z.boolean().default(false),
});
export type DesktopSettings = z.infer<typeof DesktopSettings>;

// The settings, and what this computer can do.
export const DesktopSettingsView = DesktopSettings.extend({
  // False where Agent Hub cannot keep the computer awake, such as Linux with no systemd, or when
  // the helper stopped by itself, such as a PowerShell that the computer blocks.
  keepAwakeAvailable: z.boolean(),
  // Whether Agent Hub starts when the person signs in to the computer. Null where it cannot.
  startsWithComputer: z.boolean().nullable(),
});
export type DesktopSettingsView = z.infer<typeof DesktopSettingsView>;

export const DesktopSettingsChange = z.object({
  keepAwake: z.boolean().optional(),
  startsWithComputer: z.boolean().optional(),
});
export type DesktopSettingsChange = z.infer<typeof DesktopSettingsChange>;
