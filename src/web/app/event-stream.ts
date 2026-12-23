import { EventEnvelope, streamHello, streamReset, readEvent } from "../../shared/events.ts";

export interface StreamSocket {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  close(): void;
}

export interface StreamPlace {
  readonly url: (query: string) => string;
  readonly connect: (url: string) => StreamSocket;
  readonly setTimer: (run: () => void, ms: number) => unknown;
  readonly clearTimer: (timer: unknown) => void;
  readonly retryMs?: number;
}

export interface EventStream {
  subscribe(listener: (envelope: EventEnvelope) => void): () => void;
  onConnection(listener: (connected: boolean) => void): () => void;
  // Tries at once instead of at the next timer, such as when a phone wakes or goes online.
  reconnectNow(): void;
  // Drops the socket and opens a new one, even if it looks open: after a long sleep a socket can
  // stay open with no one at the other end. The new one catches up from the last event.
  restart(): void;
  close(): void;
}

export function createEventStream(place: StreamPlace): EventStream {
  const listeners = new Set<(envelope: EventEnvelope) => void>();
  const connectionListeners = new Set<(connected: boolean) => void>();
  let epoch: string | null = null;
  let lastSeq = 0;
  let socket: StreamSocket | null = null;
  let timer: unknown;
  let closed = false;

  const receive = (raw: unknown): void => {
    let envelope: EventEnvelope;
    try {
      envelope = EventEnvelope.parse(JSON.parse(String(raw)));
    } catch {
      return;
    }
    const hello = readEvent(streamHello, envelope);
    const reset = readEvent(streamReset, envelope);
    if (hello !== null) {
      // A first connection, or a new server run: the page loads its data now, so it needs only
      // the events after this hello.
      if (epoch !== hello.epoch) lastSeq = hello.seq;
      epoch = hello.epoch;
    } else if (reset !== null) lastSeq = reset.seq;
    else lastSeq = Math.max(lastSeq, envelope.seq);
    for (const listener of listeners) listener(envelope);
  };

  const connect = (): void => {
    if (closed) return;
    const query = epoch === null ? "" : `?since=${String(lastSeq)}&epoch=${encodeURIComponent(epoch)}`;
    const current = place.connect(place.url(query));
    socket = current;
    current.onopen = () => {
      if (socket !== current) return;
      for (const listener of connectionListeners) listener(true);
    };
    current.onmessage = (event) => {
      if (socket === current) receive(event.data);
    };
    current.onclose = () => {
      if (socket !== current || closed) return;
      socket = null;
      for (const listener of connectionListeners) listener(false);
      timer = place.setTimer(connect, place.retryMs ?? 1500);
    };
  };

  connect();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onConnection(listener) {
      connectionListeners.add(listener);
      return () => connectionListeners.delete(listener);
    },
    reconnectNow() {
      if (closed || socket !== null) return;
      place.clearTimer(timer);
      connect();
    },
    restart() {
      if (closed) return;
      const old = socket;
      socket = null;
      old?.close();
      // The pages that read again after a gap hear about this one too.
      if (old !== null) for (const listener of connectionListeners) listener(false);
      place.clearTimer(timer);
      connect();
    },
    close() {
      closed = true;
      place.clearTimer(timer);
      socket?.close();
    },
  };
}
