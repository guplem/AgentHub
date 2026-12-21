import { z } from "zod";

// An event that the server sends to every open page. Declare each one with `defineEvent`,
// in the shared file of its feature, so the server and the page agree on its data.
export interface EventDefinition<T> {
  readonly type: string;
  readonly schema: z.ZodType<T>;
}

export function defineEvent<T>(type: string, schema: z.ZodType<T>): EventDefinition<T> {
  return { type, schema };
}

export const EventEnvelope = z.object({
  seq: z.number().int().nonnegative(),
  at: z.string(),
  type: z.string(),
  data: z.unknown(),
});
export type EventEnvelope = z.infer<typeof EventEnvelope>;

export function readEvent<T>(definition: EventDefinition<T>, envelope: EventEnvelope): T | null {
  if (envelope.type !== definition.type) return null;
  const parsed = definition.schema.safeParse(envelope.data);
  return parsed.success ? parsed.data : null;
}

// The first message on each connection: the server run (epoch) and its last sequence number.
export const streamHello = defineEvent(
  "stream.hello",
  z.object({ epoch: z.string(), seq: z.number().int().nonnegative() }),
);

// The page missed too much to catch up, so it must load its data again.
export const streamReset = defineEvent("stream.reset", z.object({ seq: z.number().int().nonnegative() }));
