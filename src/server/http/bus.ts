import type { EventDefinition, EventEnvelope } from "../../shared/events.ts";

export interface ReplayFrom {
  readonly since: number;
  readonly epoch: string;
}

export interface EventBus {
  readonly epoch: string;
  publish<T>(definition: EventDefinition<T>, data: T): EventEnvelope;
  subscribe(listener: (envelope: EventEnvelope) => void): () => void;
  replay(from: ReplayFrom | null): EventEnvelope[] | null;
  seq(): number;
}

export interface EventBusOptions {
  readonly capacity?: number;
  readonly now?: () => Date;
  readonly epoch?: string;
}

export function createEventBus(options: EventBusOptions = {}): EventBus {
  const capacity = options.capacity ?? 2000;
  const now = options.now ?? ((): Date => new Date());
  const epoch = options.epoch ?? crypto.randomUUID();
  const buffer: EventEnvelope[] = [];
  const listeners = new Set<(envelope: EventEnvelope) => void>();
  let seq = 0;

  return {
    epoch,
    publish(definition, data) {
      seq += 1;
      const envelope: EventEnvelope = { seq, at: now().toISOString(), type: definition.type, data };
      buffer.push(envelope);
      if (buffer.length > capacity) buffer.shift();
      for (const listener of listeners) listener(envelope);
      return envelope;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    replay(from) {
      if (from === null) return [];
      if (from.epoch !== epoch || from.since > seq) return null;
      const oldest = buffer[0]?.seq ?? seq + 1;
      if (from.since < oldest - 1) return null;
      return buffer.filter((envelope) => envelope.seq > from.since);
    },
    seq: () => seq,
  };
}
