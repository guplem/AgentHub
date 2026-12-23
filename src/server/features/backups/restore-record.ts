import { z } from "zod";

const Record = z.object({
  agentId: z.string(),
  name: z.string(),
  safetyCopy: z.string(),
  // True once the safety copy could not go back. From then on the folder is the person's to repair,
  // so no later start writes the old files over that work.
  givenUp: z.boolean().default(false),
});

// Kept on the disk while an agent's files are being replaced, so a power cut is not forgotten.
// `earlier` is what it said before: a restore that failed for good, of this agent or of another one.
export const Replacing = Record.extend({ earlier: Record.nullable().default(null) }).nullable();
export type Replacing = z.infer<typeof Replacing>;
export type Replaced = NonNullable<Replacing>;

const alone = (record: z.infer<typeof Record> | null): Replacing =>
  record === null ? null : { ...record, earlier: null };

export function newRecord(last: Replacing, of: Omit<Replaced, "givenUp" | "earlier">): Replaced {
  return { ...of, givenUp: false, earlier: last };
}

// What stays of a record once a restore of `agentId` ended well: only that of another agent.
export function withoutAgent(last: Replacing, agentId: string): Replacing {
  return (
    [last, last?.earlier ?? null].map(alone).find((each) => each !== null && each.agentId !== agentId) ?? null
  );
}

// After a try to put the safety copy back: what the agent is still a mix of, and what to remember.
// The first safety copy comes first, because it holds what the agent had before any restore.
export function afterPutBack(record: Replaced, back: boolean): { half: Replacing; keep: Replacing } {
  const { earlier } = record;
  const own = earlier?.agentId === record.agentId ? alone(earlier) : null;
  const half = own ?? (back ? null : { ...record, givenUp: true });
  return { half, keep: half ?? alone(earlier) };
}
