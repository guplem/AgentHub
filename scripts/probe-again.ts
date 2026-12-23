// A probe for issue 195: does a server get its port back at once after the one before, with pages open?
const [role = "", , port = "0"] = process.argv.slice(2);
if (role === "server") {
  try {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: Number(port),
      development: false,
      reusePort: false,
      idleTimeout: 255,
      fetch: (request, self) => {
        if (new URL(request.url).pathname === "/ws")
          return self.upgrade(request) ? undefined : new Response("no");
        if (new URL(request.url).pathname === "/end") {
          setTimeout(() => {
            void server.stop(true).then(() => process.exit(4));
          }, 50);
        }
        return new Response("ok");
      },
      websocket: { message: () => undefined },
    });
    console.log("up");
  } catch (error) {
    console.log(String((error as NodeJS.ErrnoException).code));
    process.exit(5);
  }
} else {
  const counts: Record<string, number> = {};
  const one = async (kind: string, on: number): Promise<void> => {
    let before: Bun.Subprocess<"ignore", "pipe", "inherit"> | null = null;
    for (let round = 0; round < 25; round += 1) {
      const child = Bun.spawn([process.execPath, "scripts/probe-again.ts", "server", kind, String(on)], {
        stdout: "pipe",
        stdin: "ignore",
      });
      const { value } = await child.stdout.getReader().read();
      const said = new TextDecoder().decode(value).trim();
      const name = `${kind} ${round === 0 ? "first" : "again"} ${said}`;
      counts[name] = (counts[name] ?? 0) + 1;
      if (said !== "up") {
        await Bun.sleep(300);
        continue;
      }
      const base = `http://127.0.0.1:${String(on)}`;
      const sockets = Array.from({ length: 4 }, () => new WebSocket(`${base.replace("http", "ws")}/ws`));
      await Promise.all(
        sockets.map(
          (socket) =>
            new Promise((resolve) => {
              socket.onopen = resolve;
            }),
        ),
      );
      await Promise.all(Array.from({ length: 6 }, async () => (await fetch(base)).text()));
      if (kind === "kill") child.kill(9);
      else await fetch(`${base}/end`).catch(() => undefined);
      await child.exited;
      before = child;
    }
    before?.kill();
  };
  await Promise.all([one("kill", 8_401), one("stop", 8_402), one("kill", 8_403), one("stop", 8_404)]);
  for (const [name, count] of Object.entries(counts)) console.log(`OPTION ${name}: ${String(count)}`);
}
