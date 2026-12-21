import { z } from "zod";

// What the running server tells `agenthub status` and the tray icon.
export const DesktopStatus = z.object({
  app: z.literal("agenthub"),
  version: z.string(),
  port: z.number().int(),
  // "working" while an agent works, "needs_you" while one waits for the person.
  activity: z.enum(["idle", "working", "needs_you"]),
});
export type DesktopStatus = z.infer<typeof DesktopStatus>;
