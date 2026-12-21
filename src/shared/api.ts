import { z } from "zod";

// The body of every error answer of the API.
export const ApiError = z.object({ error: z.string(), issues: z.array(z.string()).optional() });
export type ApiError = z.infer<typeof ApiError>;
