import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { EventDefinition, EventEnvelope } from "../../shared/events.ts";
import { readEvent } from "../../shared/events.ts";
import { ApiRequestError, reportApiRefusal } from "./api.ts";
import { createEventStream, type EventStream, type StreamSocket } from "./event-stream.ts";

// A page hidden longer than this opens a new socket when it shows again.
const sleepMs = 30_000;

// The server closes the socket with this code when the device may no longer use the app.
const accessEndedCode = 4401;

function browserSocket(url: string): StreamSocket {
  const socket = new WebSocket(url);
  const wrapped: StreamSocket = {
    onopen: null,
    onmessage: null,
    onclose: null,
    close: () => {
      socket.close();
    },
  };
  socket.onopen = () => wrapped.onopen?.();
  socket.onmessage = (event) => wrapped.onmessage?.({ data: event.data });
  socket.onclose = (event) => {
    if (event.code === accessEndedCode) reportApiRefusal(new ApiRequestError(401, "Access ended"));
    wrapped.onclose?.();
  };
  return wrapped;
}

const StreamContext = createContext<EventStream | null>(null);
const ConnectedContext = createContext(false);

export function EventStreamProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [stream, setStream] = useState<EventStream | null>(null);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const scheme = location.protocol === "https:" ? "wss:" : "ws:";
    const created = createEventStream({
      url: (query) => `${scheme}//${location.host}/api/events${query}`,
      connect: browserSocket,
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (timer) => {
        clearTimeout(timer as ReturnType<typeof setTimeout>);
      },
    });
    const stop = created.onConnection(setConnected);
    // A phone that wakes, or a network that comes back, tries at once. After a long sleep the
    // socket may look open while nobody answers, so it starts again.
    let hiddenAt = 0;
    const retry = (): void => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== 0 && Date.now() - hiddenAt > sleepMs) created.restart();
      else created.reconnectNow();
      hiddenAt = 0;
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    setStream(created);
    return () => {
      stop();
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
      created.close();
    };
  }, []);
  return (
    <StreamContext value={stream}>
      <ConnectedContext value={connected}>{children}</ConnectedContext>
    </StreamContext>
  );
}

export function useEventStream(listener: (envelope: EventEnvelope) => void): void {
  const stream = useContext(StreamContext);
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(() => stream?.subscribe((envelope) => latest.current(envelope)), [stream]);
}

export function useEvent<T>(definition: EventDefinition<T>, handler: (data: T) => void): void {
  useEventStream((envelope) => {
    const data = readEvent(definition, envelope);
    if (data !== null) handler(data);
  });
}

export function useConnected(): boolean {
  return useContext(ConnectedContext);
}
