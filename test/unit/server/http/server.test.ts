import { expect, test } from "bun:test";
import { createEventBus } from "../../../../src/server/http/bus.ts";
import { startHttpServer } from "../../../../src/server/http/server.ts";

const start = (port: number): ReturnType<typeof startHttpServer> =>
  startHttpServer({ port, routes: [], bus: createEventBus(), allowedHosts: () => [] });

// Two servers on one port would each get some of the requests: a person could see another person's
// agents, and a launch would wait for a server that never answers it.
test("a second Agent Hub never shares the port of the first", async () => {
  const first = start(0);
  try {
    expect(() => start(first.port ?? 0)).toThrow(expect.objectContaining({ code: "EADDRINUSE" }));
  } finally {
    await first.stop(true);
  }
});
