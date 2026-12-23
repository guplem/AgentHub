import { z } from "zod";

// Kept on the disk while an agent's files are being replaced, so a power cut is not forgotten.
export const Replacing = z
  .object({
    agentId: z.string(),
    name: z.string(),
    safetyCopy: z.string(),
    // True once the safety copy could not go back. From then on the folder is the person's to repair,
    // so no later start writes the old files over that work.
    givenUp: z.boolean().default(false),
  })
  .nullable();
export type Replacing = z.infer<typeof Replacing>;
