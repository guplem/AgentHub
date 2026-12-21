// `bun scripts/smoke-binary.ts <binary> <version>`: checks a built binary. It prints its version,
// and it starts with the fake engine in a temporary home, answers the ping and serves the page.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [binaryArg, version] = process.argv.slice(2);
if (binaryArg === undefined || version === undefined) {
  console.error("Usage: bun scripts/smoke-binary.ts <binary> <version>");
  process.exit(2);
}
const binary = resolve(binaryArg);

class SmokeFailure extends Error {}

const printed = Bun.spawnSync([binary, "version"], { stdout: "pipe" }).stdout.toString().trim();
if (printed !== version) {
  console.error(`Smoke test failed: version printed "${printed}", expected "${version}"`);
  process.exit(1);
}

const free = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
const port = String(free.port);
await free.stop(true);
const home = mkdtempSync(join(tmpdir(), "agenthub-smoke-"));
const server = Bun.spawn([binary, "run"], {
  env: { ...process.env, AGENTHUB_HOME: home, AGENTHUB_PORT: port, AGENTHUB_ENGINE: "fake" },
  stdout: "inherit",
  stderr: "inherit",
});
const base = `http://127.0.0.1:${port}`;

async function check(): Promise<void> {
  let ping: { version?: string; fakeEngine?: boolean } | null = null;
  for (let attempt = 0; attempt < 120 && ping === null; attempt += 1) {
    if (server.exitCode !== null)
      throw new SmokeFailure(`the server stopped with code ${String(server.exitCode)}`);
    ping = await fetch(`${base}/api/system/ping`).then(
      (response) =>
        response.ok ? (response.json() as Promise<{ version?: string; fakeEngine?: boolean }>) : null,
      () => null,
    );
    if (ping === null) await Bun.sleep(250);
  }
  if (ping === null || ping.version !== version || ping.fakeEngine !== true) {
    throw new SmokeFailure(`ping answered ${JSON.stringify(ping)}`);
  }
  const page = await (await fetch(`${base}/`)).text();
  if (!page.includes('id="root"')) throw new SmokeFailure("the page has no root element");
  const icon = await fetch(`${base}/assets/icons/icon-192.png`);
  if (!(icon.headers.get("content-type") ?? "").includes("image/png")) {
    throw new SmokeFailure("the manifest icon is not served");
  }
}

try {
  await check();
  console.log(`Smoke test passed for ${binaryArg} ${version}.`);
} catch (error) {
  console.error(`Smoke test failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  server.kill();
  await server.exited;
  rmSync(home, { recursive: true, force: true });
}
