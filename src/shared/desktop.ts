import { z } from "zod";

// What the running server tells `agenthub status` and the tray icon.
export const DesktopStatus = z.object({
  app: z.literal("agenthub"),
  version: z.string(),
  port: z.number().int(),
  // "working" while an agent works, "needs_you" while one waits for the person.
  activity: z.enum(["idle", "working", "needs_you"]),
  // True when a supervisor starts the server again after a restart request.
  supervised: z.boolean(),
  // The process of the server, for the tray and the tests.
  pid: z.number().int(),
  // When this server started, so a restart can tell the new server from the old one.
  startedAt: z.string(),
});
export type DesktopStatus = z.infer<typeof DesktopStatus>;
