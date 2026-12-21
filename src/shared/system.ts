import { z } from "zod";

export const Ping = z.object({ app: z.literal("agenthub"), version: z.string(), fakeEngine: z.boolean() });
export type Ping = z.infer<typeof Ping>;
