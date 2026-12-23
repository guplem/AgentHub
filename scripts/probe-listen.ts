// A probe for issue 195: can two programs listen on one port of Windows?
const [mode, port] = [process.argv[2] ?? "", Number(process.argv[3] ?? "7999")];
const net = await import("node:net");
async function hold(kind: string): Promise<string> {
  try {
    if (kind === "serve")
      Bun.serve({ hostname: "127.0.0.1", port, fetch: () => new Response(String(process.pid)) });
    if (kind === "listen")
      Bun.listen({ hostname: "127.0.0.1", port, exclusive: true, socket: { data: () => undefined } });
    if (kind === "net")
      await new Promise<void>((resolve, reject) => {
        const server = net.createServer(() => undefined);
        server.once("error", reject);
        server.listen({ host: "127.0.0.1", port, exclusive: true }, resolve);
      });
    return "listens";
  } catch (error) {
    return `refused: ${String((error as NodeJS.ErrnoException).code)}`;
  }
}
if (mode !== "") {
  console.log(await hold(mode));
  setTimeout(() => process.exit(0), 6_000);
} else {
  let next = 8_100;
  for (const first of ["serve", "listen", "net"])
    for (const second of ["serve", "listen", "net"]) {
      next += 1;
      const start = (kind: string): Bun.Subprocess<"ignore", "pipe", "inherit"> =>
        Bun.spawn([process.execPath, "scripts/probe-listen.ts", kind, String(next)], { stdout: "pipe" });
      const a = start(first);
      await Bun.sleep(1_500);
      const b = start(second);
      console.log(
        `LISTEN ${first} then ${second}: ${(await new Response(a.stdout).text()).trim()} / ${(await new Response(b.stdout).text()).trim()}`,
      );
    }
}
