// The Agent Hub of another person on this computer: it answers on the port, and holds no lock of this home.
export interface OtherAgentHub {
  readonly port: number;
  readonly asked: string[];
  readonly stop: () => Promise<void>;
}

export function otherAgentHub(): OtherAgentHub {
  const asked: string[] = [];
  const server: Bun.Server<undefined> = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request): Response => {
      asked.push(`${request.method} ${new URL(request.url).pathname}`);
      return Response.json({
        app: "agenthub",
        version: "9.9.9",
        port: server.port,
        activity: "working",
        supervised: true,
        pid: 1,
        startedAt: "2026-01-01T00:00:00Z",
      });
    },
  });
  return { port: server.port ?? 0, asked, stop: () => server.stop(true) };
}
