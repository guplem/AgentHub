import { afterAll, expect, test } from "bun:test";
import { lookAtPort } from "../../../../src/server/cli/launch-look.ts";

const status = {
  app: "agenthub",
  version: "1.2.3",
  port: 1,
  activity: "idle",
  supervised: true,
  pid: 77,
  startedAt: "x",
};
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json(status) });
afterAll(() => server.stop(true));

test("a look at the port says how long the answer took, and whose server it is", async () => {
  expect(await lookAtPort(server.port!, 77)).toMatch(
    /^The server answered after \d+ ms: 200, process 77\. The lock names 77\.$/,
  );
  expect(await lookAtPort(server.port!, null)).toContain("The lock names nobody.");
});

test("a look at a port where nothing answers says why", async () => {
  const gone = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = gone.port!;
  await gone.stop(true);
  expect(await lookAtPort(port, 77)).toMatch(
    /^The server gave no answer after \d+ ms: .+\. The lock names 77\.$/,
  );
});
