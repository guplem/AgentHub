// `bun run site:serve`: builds the website in both states and serves it as GitHub Pages does, under a
// path: /AgentHub/ before the first release, /released/AgentHub/ after it. The browser specs use it.
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { buildSite } from "./lib/build-site.ts";

const port = Number(process.env["AGENTHUB_SITE_PORT"] ?? 7462);
const folder = mkdtempSync(join(tmpdir(), "agenthub-site-"));
await Promise.all([
  buildSite({ out: join(folder, "AgentHub"), release: null }),
  buildSite({ out: join(folder, "released/AgentHub"), release: "1.2.3" }),
]);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch(request) {
    const url = new URL(request.url);
    const path = normalize(decodeURIComponent(url.pathname));
    let file = join(folder, path);
    if (file.startsWith(folder) && existsSync(file) && statSync(file).isDirectory()) {
      if (!path.endsWith("/")) return Response.redirect(`${url.pathname}/`, 301);
      file = join(file, "index.html");
    }
    if (file.startsWith(folder) && existsSync(file)) return new Response(Bun.file(file));
    return new Response(Bun.file(join(folder, "AgentHub/404.html")), { status: 404 });
  },
});
const stop = (): void => {
  void server.stop(true);
  rmSync(folder, { recursive: true, force: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.stdout.write(
  `http://127.0.0.1:${String(port)}/AgentHub/ (no release), http://127.0.0.1:${String(port)}/released/AgentHub/\n`,
);
