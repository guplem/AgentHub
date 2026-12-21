// Why the last start of the server failed, for a person who cannot see its output: the start at
// login has no window. `agenthub status` and the tray read it. A good start removes it.
import { readFileSync, rmSync } from "node:fs";
import { z } from "zod";
import { writeFileAtomic } from "../state/files.ts";

export const StartProblem = z.object({
  kind: z.literal("port_taken"),
  port: z.number().int(),
  at: z.string(),
});
export type StartProblem = z.infer<typeof StartProblem>;

export async function writeStartProblem(file: string, problem: StartProblem): Promise<void> {
  await writeFileAtomic(file, `${JSON.stringify(problem, null, 2)}\n`);
}

export function readStartProblem(file: string): StartProblem | null {
  try {
    const parsed = StartProblem.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearStartProblem(file: string): void {
  try {
    rmSync(file, { force: true });
  } catch {
    // A file that cannot go now goes at the next good start.
  }
}
