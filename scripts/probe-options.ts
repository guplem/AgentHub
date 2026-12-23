// A probe for issue 195: which option lets two servers share a port of Windows?
import { startHttpServer } from "../src/server/http/server.ts";
import { createEventBus } from "../src/server/http/bus.ts";
import page from "../src/web/index.html";
const answer = (): Response => new Response("ok");
const websocket = { message: (): undefined => undefined };
const base = { hostname: "127.0.0.1" };
const shapes: Record<string, (port: number) => unknown> = {
  plain: (port) => Bun.serve({ ...base, port, fetch: answer }),
  idle: (port) => Bun.serve({ ...base, port, idleTimeout: 255, fetch: answer }),
  production: (port) => Bun.serve({ ...base, port, development: false, fetch: answer }),
  routes: (port) => Bun.serve({ ...base, port, routes: { "/*": answer } }),
  html: (port) => Bun.serve({ ...base, port, development: false, routes: { "/*": page } }),
  websocket: (port) => Bun.serve({ ...base, port, fetch: answer, websocket }),
  exclusive: (port) => Bun.serve({ ...base, port, reusePort: false, fetch: answer }),
  ours: (port) =>
    startHttpServer({ port, routes: [], bus: createEventBus(), allowedHosts: () => [], webPage: page }),
};
const [shape = "", port = "0"] = process.argv.slice(-2);
const make = shapes[shape];
if (make !== undefined) {
  try {
    make(Number(port));
    console.log("listens");
  } catch (error) {
    console.log(`refused ${String((error as NodeJS.ErrnoException).code)}`);
  }
  setTimeout(() => process.exit(0), 5_000);
} else {
  const self = Bun.main.endsWith("probe-options.ts")
    ? [process.execPath, "scripts/probe-options.ts"]
    : [process.execPath];
  const start = (kind: string, on: number): Bun.Subprocess<"ignore", "pipe", "inherit"> =>
    Bun.spawn([...self, kind, String(on)], { stdout: "pipe" });
  const said = async (child: Bun.Subprocess<"ignore", "pipe", "inherit">): Promise<string> =>
    (await new Response(child.stdout).text()).trim();
  const names = Object.keys(shapes);
  const pairs = [...names.map((name) => [name, name]), ["ours", "plain"], ["plain", "ours"]];
  await Promise.all(
    pairs.map(async ([first = "", second = ""], index) => {
      const on = 8_300 + index;
      const a = start(first, on);
      await Bun.sleep(3_000);
      const b = start(second, on);
      console.log(
        `OPTION ${self.length === 1 ? "compiled" : "source"} ${first} then ${second}: ${await said(a)} / ${await said(b)}`,
      );
    }),
  );
}
