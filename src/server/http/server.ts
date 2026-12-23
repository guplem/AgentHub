import type { HTMLBundle, Server, ServerWebSocket } from "bun";
import { streamHello, streamReset } from "../../shared/events.ts";
import type { AccessCheck } from "./access.ts";
import type { EventBus, ReplayFrom } from "./bus.ts";
import { guardRequest } from "./guard.ts";
import { answerTokenPage, type TokenPages } from "./token-pages.ts";
import { probe } from "../platform/probe.ts";
import { createRouter, json, type Route } from "./router.ts";

export interface HttpServerOptions {
  readonly port: number;
  readonly routes: readonly Route[];
  readonly bus: EventBus;
  readonly allowedHosts: (port: number) => readonly string[];
  // Who may use the API, after the Host/Origin guard. None: everyone the guard lets in.
  readonly checkAccess?: AccessCheck;
  readonly tokenPages?: readonly TokenPages[];
  readonly webPage?: HTMLBundle;
  // Fixed addresses served from files, such as the manifest icons.
  readonly webFiles?: Readonly<Record<string, string>>;
}

interface SocketData {
  readonly from: ReplayFrom | null;
  readonly revoked: (() => boolean) | null;
  stop: (() => void) | null;
}

function replayFrom(url: URL): ReplayFrom | null {
  const since = Number(url.searchParams.get("since"));
  const epoch = url.searchParams.get("epoch");
  if (epoch === null || !Number.isInteger(since) || since < 0) return null;
  return { since, epoch };
}

function openSocket(bus: EventBus, socket: ServerWebSocket<SocketData>): void {
  const send = (value: unknown): void => {
    if (socket.data.revoked?.() === true) {
      socket.data.stop?.();
      socket.close(4401, "Access ended");
      return;
    }
    socket.send(JSON.stringify(value));
  };
  const at = new Date().toISOString();
  send({ seq: bus.seq(), at, type: streamHello.type, data: { epoch: bus.epoch, seq: bus.seq() } });
  const missed = bus.replay(socket.data.from);
  if (missed === null) send({ seq: bus.seq(), at, type: streamReset.type, data: { seq: bus.seq() } });
  else for (const envelope of missed) send(envelope);
  socket.data.stop = bus.subscribe(send);
}

// Listens only on 127.0.0.1. Other devices reach the app through a tunnel, never through the network card.
export function startHttpServer(options: HttpServerOptions): Server<SocketData> {
  const router = createRouter(options.routes);
  const guarded =
    (handle: (request: Request, server: Server<SocketData>) => Promise<Response | undefined> | Response) =>
    (request: Request, server: Server<SocketData>): Promise<Response | undefined> | Response => {
      const refused = guardRequest(request, options.allowedHosts(server.port ?? options.port));
      return refused === null ? handle(request, server) : json({ error: refused }, 403);
    };
  const api = guarded(async (request, server) => {
    const mark = new URL(request.url).searchParams.get("probe");
    if (mark !== null) probe(`server got ${mark}`);
    const access = (await options.checkAccess?.(request)) ?? { allowed: true };
    if (!access.allowed) return access.response;
    if (mark !== null) probe(`server let in ${mark}`);
    const url = new URL(request.url);
    if (url.pathname === "/api/events") {
      const data: SocketData = { from: replayFrom(url), revoked: access.revoked ?? null, stop: null };
      return server.upgrade(request, { data }) ? undefined : json({ error: "WebSocket upgrade failed" }, 400);
    }
    return (await router(request)) ?? json({ error: "Not found" }, 404);
  });
  return Bun.serve({
    hostname: "127.0.0.1",
    port: options.port,
    idleTimeout: 255,
    development: false,
    routes: {
      ...Object.fromEntries(
        Object.entries(options.webFiles ?? {}).map(([path, file]) => [
          path,
          () => new Response(Bun.file(file)),
        ]),
      ),
      ...Object.fromEntries(
        (options.tokenPages ?? []).map((pages) => [
          `${pages.prefix}*`,
          (request: Request, server: Server<SocketData>) =>
            answerTokenPage(pages, request, options.allowedHosts(server.port ?? options.port)),
        ]),
      ),
      "/api/*": api,
      "/*": options.webPage ?? guarded(() => new Response("Not found", { status: 404 })),
    },
    websocket: {
      data: {} as SocketData,
      open: (socket) => {
        openSocket(options.bus, socket);
      },
      message: () => undefined,
      close: (socket) => {
        socket.data.stop?.();
      },
    },
  });
}
