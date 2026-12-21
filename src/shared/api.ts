import { z } from "zod";

// The body of every error answer of the API.
// `code` names an error that the page handles by itself, such as `pairing_required`.
export const ApiError = z.object({
  error: z.string(),
  code: z.string().optional(),
  issues: z.array(z.string()).optional(),
});
export type ApiError = z.infer<typeof ApiError>;
