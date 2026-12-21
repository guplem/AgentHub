import { z } from "zod";

export const Ping = z.object({ app: z.literal("agenthub"), version: z.string() });
export type Ping = z.infer<typeof Ping>;
